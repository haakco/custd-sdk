//! Offline verification of Custd application access tokens against the issuer's JWKS.
//!
//! Mirrors the canonical Go `ApplicationTokenVerifier` in `sdk-go/application_token_verifier.go`
//! and `sdk-go/application_token_keys.go`.

use std::collections::HashMap;
use std::fmt;
use std::sync::{Arc, Mutex};
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use base64::Engine;
use base64::engine::general_purpose::URL_SAFE_NO_PAD;
use ring::digest::{SHA256, digest};
use ring::signature::{RSA_PKCS1_2048_8192_SHA256, RsaPublicKeyComponents};
use serde::Deserialize;

use crate::Error;
use crate::transport::{HttpRequest, Method, Transport, UreqTransport, is_secure_or_local_http};
use crate::wire::null_as_empty;

const APPLICATION_ACCESS_TOKEN_PURPOSE: &str = "application_access";
const APPLICATION_PRINCIPAL_KIND: &str = "application";
const APPLICATION_GROUP_PREFIX: &str = "custd-group-";
const APPLICATION_AUDIENCE_SLUG_MAX: usize = 48;
const APPLICATION_TOKEN_MAX_BYTES: usize = 16 << 10;
const DEFAULT_APPLICATION_TOKEN_LEEWAY: Duration = Duration::from_secs(30);
const MAX_APPLICATION_TOKEN_LEEWAY: Duration = Duration::from_secs(120);
const DEFAULT_APPLICATION_KEYS_INTERVAL: Duration = Duration::from_secs(15 * 60);
const MIN_APPLICATION_KEYS_REFETCH: Duration = Duration::from_secs(3);
const APPLICATION_KEYS_FETCH_TIMEOUT: Duration = Duration::from_secs(5);
const MAX_JWKS_RESPONSE_BYTES: usize = 1 << 20;

/// Clock provider used by [`ApplicationTokenVerifier`].
type ClockFn = Arc<dyn Fn() -> SystemTime + Send + Sync>;

/// Why an application access token could not be verified. Neither variant ever includes the raw
/// token value.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum ApplicationTokenError {
    /// Verifier configuration is missing or invalid.
    InvalidConfig(String),
    /// The token is malformed, wrongly signed, expired, or issued for another issuer, audience, or
    /// environment. Callers should treat this as HTTP 401 Unauthorized.
    Refused(String),
    /// The issuer's signing keys could not be read, so the token could not be checked. Callers
    /// should treat this as HTTP 503 Service Unavailable.
    KeysUnavailable(String),
}

impl ApplicationTokenError {
    /// Reports whether this error is a token refusal (malformed, bad signature, expired, wrong
    /// issuer/audience/environment/group).
    pub fn is_refused(&self) -> bool {
        matches!(self, Self::Refused(_))
    }

    /// Reports whether this error occurred because signing keys could not be fetched.
    pub fn is_keys_unavailable(&self) -> bool {
        matches!(self, Self::KeysUnavailable(_))
    }
}

impl fmt::Display for ApplicationTokenError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::InvalidConfig(msg) => write!(f, "custd: {msg}"),
            Self::Refused(reason) => write!(f, "custd: application token refused: {reason}"),
            Self::KeysUnavailable(reason) => {
                write!(
                    f,
                    "custd: application token signing keys unavailable: {reason}"
                )
            }
        }
    }
}

impl std::error::Error for ApplicationTokenError {}

impl From<ApplicationTokenError> for Error {
    fn from(error: ApplicationTokenError) -> Self {
        match error {
            ApplicationTokenError::InvalidConfig(msg) => Error::InvalidInput(msg),
            ApplicationTokenError::Refused(msg) => {
                Error::InvalidResponse(format!("application token refused: {msg}"))
            }
            ApplicationTokenError::KeysUnavailable(msg) => {
                Error::Transport(format!("application token signing keys unavailable: {msg}"))
            }
        }
    }
}

/// Configuration for [`ApplicationTokenVerifier`]. `issuer`, `audience`, and `environment_id` are
/// required.
#[derive(Debug, Clone, Default)]
pub struct ApplicationTokenVerifierConfig {
    /// Custd sign-in issuer, for example `https://login.custd.com/`. Trailing slashes are ignored.
    pub issuer: String,
    /// Application carrier audience the access token is issued for, not the OAuth client ID.
    pub audience: String,
    /// Custd environment UUID the application serves. Tokens from other environments are refused.
    pub environment_id: String,
    /// Optional JWKS URL; defaults to `<issuer>/.well-known/jwks.json`.
    pub jwks_url: Option<String>,
    /// How long signing keys are cached before re-reading. Defaults to 15 minutes.
    pub key_refresh_interval: Option<Duration>,
    /// Allowed clock skew on `exp` and `nbf`. Defaults to 30 seconds; at most 2 minutes.
    pub leeway: Option<Duration>,
}

/// The signed-in person a verified application access token acts for.
///
/// Key accounts by `(issuer, subject)`. `organisation_id` is the single organisation this token
/// was issued for.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ApplicationPrincipal {
    pub subject: String,
    pub environment_id: String,
    pub organisation_id: String,
    pub role: String,
    pub roles: Vec<String>,
    pub permissions: Vec<String>,
    pub acr: String,
    pub auth_time: Option<SystemTime>,
    pub amr: Vec<String>,
    pub groups: Vec<String>,
    pub expires_at: SystemTime,
}

impl ApplicationPrincipal {
    /// Reports whether the principal holds `perm`.
    pub fn has_permission(&self, perm: &str) -> bool {
        !perm.is_empty() && self.permissions.iter().any(|p| p == perm)
    }

    /// Reports whether the principal holds at least one permission in `perms`.
    pub fn has_any_permission(&self, perms: &[&str]) -> bool {
        perms.iter().any(|perm| self.has_permission(perm))
    }

    /// Reports whether the principal holds every permission in `perms`.
    pub fn has_all_permissions(&self, perms: &[&str]) -> bool {
        perms.iter().all(|perm| self.has_permission(perm))
    }
}

/// Checks Custd application access tokens offline against the issuer's published RSA signing keys.
///
/// Safe for concurrent use across threads. Signing keys are fetched lazily on first use, cached
/// for `key_refresh_interval` (default 15m), and refetched on an unknown `kid` at most once every
/// 3 seconds.
#[derive(Clone)]
pub struct ApplicationTokenVerifier {
    issuer: String,
    audience: String,
    environment_id: String,
    required_group: String,
    leeway: Duration,
    keys: Arc<ApplicationSigningKeys>,
    now: ClockFn,
}

impl fmt::Debug for ApplicationTokenVerifier {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.debug_struct("ApplicationTokenVerifier")
            .field("issuer", &self.issuer)
            .field("audience", &self.audience)
            .field("environment_id", &self.environment_id)
            .field("leeway", &self.leeway)
            .finish()
    }
}

impl ApplicationTokenVerifier {
    /// Validates the configuration and creates a verifier without contacting the issuer.
    pub fn new(
        config: ApplicationTokenVerifierConfig,
    ) -> std::result::Result<Self, ApplicationTokenError> {
        let transport: Arc<dyn Transport> =
            Arc::new(UreqTransport::with_timeout(APPLICATION_KEYS_FETCH_TIMEOUT));
        Self::with_transport_and_clock(config, transport, Arc::new(SystemTime::now))
    }

    pub(crate) fn with_transport(
        config: ApplicationTokenVerifierConfig,
        transport: Arc<dyn Transport>,
    ) -> std::result::Result<Self, ApplicationTokenError> {
        Self::with_transport_and_clock(config, transport, Arc::new(SystemTime::now))
    }

    /// Overrides the clock for deterministic tests.
    pub fn with_clock<F>(self, now: F) -> Self
    where
        F: Fn() -> SystemTime + Send + Sync + 'static,
    {
        let clock: ClockFn = Arc::new(now);
        let keys = Arc::new(ApplicationSigningKeys::new(
            self.keys.url.clone(),
            Arc::clone(&self.keys.transport),
            self.keys.interval,
            Arc::clone(&clock),
        ));
        Self {
            keys,
            now: clock,
            ..self
        }
    }

    pub(crate) fn with_transport_and_clock(
        config: ApplicationTokenVerifierConfig,
        transport: Arc<dyn Transport>,
        now: ClockFn,
    ) -> std::result::Result<Self, ApplicationTokenError> {
        let issuer = config.issuer.trim().trim_end_matches('/').to_owned();
        let audience = config.audience.trim().to_owned();
        let environment_id = config.environment_id.trim().to_ascii_lowercase();
        if issuer.is_empty() || audience.is_empty() || environment_id.is_empty() {
            return Err(ApplicationTokenError::InvalidConfig(
                "application token verifier requires issuer, audience and environment_id"
                    .to_owned(),
            ));
        }

        let jwks_url = config
            .jwks_url
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .map(str::to_owned)
            .unwrap_or_else(|| format!("{issuer}/.well-known/jwks.json"));

        if !is_secure_or_local_http(&issuer) || !is_secure_or_local_http(&jwks_url) {
            return Err(ApplicationTokenError::InvalidConfig(
                "issuer and JWKS URL must use https unless they target localhost".to_owned(),
            ));
        }

        let leeway = match config.leeway {
            Some(d) if !d.is_zero() => d,
            _ => DEFAULT_APPLICATION_TOKEN_LEEWAY,
        };
        if leeway > MAX_APPLICATION_TOKEN_LEEWAY {
            return Err(ApplicationTokenError::InvalidConfig(format!(
                "application token leeway must be at most {}s",
                MAX_APPLICATION_TOKEN_LEEWAY.as_secs()
            )));
        }

        let interval = match config.key_refresh_interval {
            Some(d) if !d.is_zero() => d,
            _ => DEFAULT_APPLICATION_KEYS_INTERVAL,
        };

        let required_group = application_audience_group(&environment_id, &audience);
        let keys = Arc::new(ApplicationSigningKeys::new(
            jwks_url,
            transport,
            interval,
            Arc::clone(&now),
        ));

        Ok(Self {
            issuer,
            audience,
            environment_id,
            required_group,
            leeway,
            keys,
            now,
        })
    }

    /// Verifies the token's signature, issuer, audience, expiry, not-before, environment, and
    /// audience group, returning the signed-in [`ApplicationPrincipal`].
    pub fn verify(
        &self,
        token: &str,
    ) -> std::result::Result<ApplicationPrincipal, ApplicationTokenError> {
        let (parts, header) = split_application_token(token)?;
        let key = self.keys.key(&header.kid)?;
        verify_rs256(&key, &parts)?;
        let claims = decode_application_claims(parts[1])?;
        if let Some(reason) = self.refusal(&claims) {
            return Err(ApplicationTokenError::Refused(reason.to_owned()));
        }
        Ok(claims.into_principal())
    }

    fn refusal(&self, claims: &ApplicationAccessTokenClaims) -> Option<&'static str> {
        let now = (self.now)();
        let ext = &claims.ext;

        if claims.iss.trim_end_matches('/') != self.issuer {
            return Some("issuer mismatch");
        }
        if claims.aud.len() != 1 || claims.aud[0] != self.audience {
            return Some("audience mismatch");
        }
        let exp_time = unix_secs_to_system_time(claims.exp);
        if claims.exp <= 0
            || exp_time.is_none_or(|exp| {
                exp.checked_add(self.leeway)
                    .is_none_or(|deadline| now > deadline)
            })
        {
            return Some("token expired");
        }
        if claims.nbf != 0 {
            let nbf_time = unix_secs_to_system_time(claims.nbf);
            if nbf_time.is_none_or(|nbf| {
                now.checked_add(self.leeway)
                    .is_none_or(|shifted| shifted < nbf)
            }) {
                return Some("token not yet valid");
            }
        }
        if ext.principal_kind != APPLICATION_PRINCIPAL_KIND
            || ext.token_purpose != APPLICATION_ACCESS_TOKEN_PURPOSE
        {
            return Some("not an application access token");
        }
        if !ext
            .environment_id
            .eq_ignore_ascii_case(&self.environment_id)
        {
            return Some("environment mismatch");
        }
        if !ext.groups.iter().any(|group| group == &self.required_group) {
            return Some("audience group missing");
        }
        if claims.sub.is_empty()
            || claims.sub != ext.application_principal_id
            || ext.organisation_id.is_empty()
        {
            return Some("principal incomplete");
        }
        None
    }
}

fn unix_secs_to_system_time(secs: i64) -> Option<SystemTime> {
    if secs >= 0 {
        UNIX_EPOCH.checked_add(Duration::from_secs(secs as u64))
    } else {
        UNIX_EPOCH.checked_sub(Duration::from_secs(secs.unsigned_abs()))
    }
}

#[derive(Deserialize)]
struct ApplicationTokenHeader {
    #[serde(default)]
    alg: String,
    #[serde(default)]
    kid: String,
}

#[derive(Deserialize)]
struct ApplicationAccessTokenClaims {
    #[serde(default)]
    iss: String,
    #[serde(default)]
    sub: String,
    #[serde(default, deserialize_with = "deserialize_audiences")]
    aud: Vec<String>,
    #[serde(default)]
    exp: i64,
    #[serde(default)]
    nbf: i64,
    #[serde(default)]
    auth_time: i64,
    #[serde(default)]
    acr: String,
    #[serde(default, deserialize_with = "null_as_empty")]
    amr: Vec<String>,
    #[serde(default, deserialize_with = "null_as_empty")]
    application_roles: Vec<String>,
    #[serde(default, deserialize_with = "null_as_empty")]
    permissions: Vec<String>,
    #[serde(default)]
    ext: ApplicationTokenExtension,
}

#[derive(Default, Deserialize)]
struct ApplicationTokenExtension {
    #[serde(default)]
    environment_id: String,
    #[serde(default)]
    organisation_id: String,
    #[serde(default)]
    principal_kind: String,
    #[serde(default)]
    application_principal_id: String,
    #[serde(default)]
    application_role: String,
    #[serde(default, deserialize_with = "null_as_empty")]
    application_roles: Vec<String>,
    #[serde(default, deserialize_with = "null_as_empty")]
    permissions: Vec<String>,
    #[serde(default)]
    token_purpose: String,
    #[serde(default, deserialize_with = "null_as_empty")]
    groups: Vec<String>,
    #[serde(default, deserialize_with = "null_as_empty")]
    amr: Vec<String>,
    #[serde(default)]
    acr: String,
    #[serde(default)]
    auth_time: i64,
}

fn deserialize_audiences<'de, D>(deserializer: D) -> std::result::Result<Vec<String>, D::Error>
where
    D: serde::Deserializer<'de>,
{
    #[derive(Deserialize)]
    #[serde(untagged)]
    enum AudienceWire {
        Single(String),
        List(Vec<String>),
        Null,
    }
    match Option::<AudienceWire>::deserialize(deserializer)? {
        Some(AudienceWire::Single(s)) => Ok(vec![s]),
        Some(AudienceWire::List(list)) => Ok(list),
        Some(AudienceWire::Null) | None => Ok(Vec::new()),
    }
}

impl ApplicationAccessTokenClaims {
    fn into_principal(self) -> ApplicationPrincipal {
        let amr = if self.amr.is_empty() {
            self.ext.amr
        } else {
            self.amr
        };
        let roles = if !self.ext.application_roles.is_empty() {
            self.ext.application_roles
        } else if !self.application_roles.is_empty() {
            self.application_roles
        } else if !self.ext.application_role.is_empty() {
            vec![self.ext.application_role.clone()]
        } else {
            Vec::new()
        };
        let permissions = if self.ext.permissions.is_empty() {
            self.permissions
        } else {
            self.ext.permissions
        };
        let acr = if self.acr.is_empty() {
            self.ext.acr
        } else {
            self.acr
        };
        let auth_time_unix = if self.auth_time > 0 {
            self.auth_time
        } else {
            self.ext.auth_time
        };
        let auth_time =
            (auth_time_unix > 0).then(|| UNIX_EPOCH + Duration::from_secs(auth_time_unix as u64));
        let expires_at = UNIX_EPOCH + Duration::from_secs(self.exp.max(0) as u64);

        ApplicationPrincipal {
            subject: self.sub,
            environment_id: self.ext.environment_id,
            organisation_id: self.ext.organisation_id,
            role: self.ext.application_role,
            roles,
            permissions,
            acr,
            auth_time,
            amr,
            groups: self.ext.groups,
            expires_at,
        }
    }
}

fn split_application_token(
    token: &str,
) -> std::result::Result<([&str; 3], ApplicationTokenHeader), ApplicationTokenError> {
    let token = token.trim();
    if token.is_empty() || token.len() > APPLICATION_TOKEN_MAX_BYTES {
        return Err(ApplicationTokenError::Refused(
            "token is empty or too large".to_owned(),
        ));
    }
    let mut split = token.split('.');
    let Some(p0) = split.next() else {
        return Err(ApplicationTokenError::Refused(
            "token is not a signed JWT".to_owned(),
        ));
    };
    let Some(p1) = split.next() else {
        return Err(ApplicationTokenError::Refused(
            "token is not a signed JWT".to_owned(),
        ));
    };
    let Some(p2) = split.next() else {
        return Err(ApplicationTokenError::Refused(
            "token is not a signed JWT".to_owned(),
        ));
    };
    if split.next().is_some() {
        return Err(ApplicationTokenError::Refused(
            "token is not a signed JWT".to_owned(),
        ));
    }
    let raw_header = URL_SAFE_NO_PAD
        .decode(p0)
        .map_err(|_| ApplicationTokenError::Refused("token header is malformed".to_owned()))?;
    let header: ApplicationTokenHeader = serde_json::from_slice(&raw_header)
        .map_err(|_| ApplicationTokenError::Refused("token header is malformed".to_owned()))?;
    if header.alg != "RS256" || header.kid.is_empty() {
        return Err(ApplicationTokenError::Refused(
            "token must be RS256 with a key ID".to_owned(),
        ));
    }
    Ok(([p0, p1, p2], header))
}

fn verify_rs256(
    key: &RsaPublicKeyMaterial,
    parts: &[&str; 3],
) -> std::result::Result<(), ApplicationTokenError> {
    let signature = URL_SAFE_NO_PAD
        .decode(parts[2])
        .map_err(|_| ApplicationTokenError::Refused("token signature is malformed".to_owned()))?;
    let signed_input = format!("{}.{}", parts[0], parts[1]);
    let components = RsaPublicKeyComponents {
        n: key.n.as_slice(),
        e: key.e.as_slice(),
    };
    components
        .verify(
            &RSA_PKCS1_2048_8192_SHA256,
            signed_input.as_bytes(),
            &signature,
        )
        .map_err(|_| ApplicationTokenError::Refused("token signature is invalid".to_owned()))
}

fn decode_application_claims(
    payload: &str,
) -> std::result::Result<ApplicationAccessTokenClaims, ApplicationTokenError> {
    let raw = URL_SAFE_NO_PAD
        .decode(payload)
        .map_err(|_| ApplicationTokenError::Refused("token claims are malformed".to_owned()))?;
    serde_json::from_slice(&raw)
        .map_err(|_| ApplicationTokenError::Refused("token claims are malformed".to_owned()))
}

/// Computes the Custd audience group for one environment and audience:
/// `custd-group-<lower(environment_id)>-<slug>`. Audiences longer than 48 bytes are truncated to
/// 48 bytes, stripped of leading/trailing `-`, and suffixed with `-<8-hex-sha256>`.
pub(crate) fn application_audience_group(environment_id: &str, audience: &str) -> String {
    let slug = if audience.len() > APPLICATION_AUDIENCE_SLUG_MAX {
        let sum = digest(&SHA256, audience.as_bytes());
        let suffix = encode_hex(&sum.as_ref()[..4]);
        let truncated =
            String::from_utf8_lossy(&audience.as_bytes()[..APPLICATION_AUDIENCE_SLUG_MAX]);
        format!("{}-{suffix}", truncated.trim_matches('-'))
    } else {
        audience.to_owned()
    };
    format!(
        "{APPLICATION_GROUP_PREFIX}{}-{slug}",
        environment_id.to_ascii_lowercase()
    )
}

pub(crate) fn encode_hex(bytes: &[u8]) -> String {
    const HEX: &[u8; 16] = b"0123456789abcdef";
    let mut out = String::with_capacity(bytes.len() * 2);
    for &b in bytes {
        out.push(HEX[(b >> 4) as usize] as char);
        out.push(HEX[(b & 0x0f) as usize] as char);
    }
    out
}

#[derive(Clone)]
struct RsaPublicKeyMaterial {
    n: Vec<u8>,
    e: Vec<u8>,
}

struct SigningKeysState {
    keys: Option<HashMap<String, RsaPublicKeyMaterial>>,
    loaded_at: Option<SystemTime>,
    attempted_at: Option<SystemTime>,
    fetch_err: Option<String>,
}

struct ApplicationSigningKeys {
    url: String,
    transport: Arc<dyn Transport>,
    interval: Duration,
    now: ClockFn,
    state: Mutex<SigningKeysState>,
}

impl ApplicationSigningKeys {
    fn new(url: String, transport: Arc<dyn Transport>, interval: Duration, now: ClockFn) -> Self {
        Self {
            url,
            transport,
            interval,
            now,
            state: Mutex::new(SigningKeysState {
                keys: None,
                loaded_at: None,
                attempted_at: None,
                fetch_err: None,
            }),
        }
    }

    fn key(
        &self,
        key_id: &str,
    ) -> std::result::Result<RsaPublicKeyMaterial, ApplicationTokenError> {
        let mut state = self.state.lock().unwrap_or_else(|e| e.into_inner());
        let now = (self.now)();
        let mut known = state.keys.as_ref().and_then(|map| map.get(key_id)).cloned();
        let stale = state.keys.is_none()
            || state
                .loaded_at
                .is_none_or(|loaded| elapsed_at_least(now, loaded, self.interval));
        let can_refetch = state
            .attempted_at
            .is_none_or(|attempted| elapsed_at_least(now, attempted, MIN_APPLICATION_KEYS_REFETCH));

        if (stale || known.is_none()) && can_refetch {
            state.attempted_at = Some(now);
            match self.fetch() {
                Ok(fetched) => {
                    state.keys = Some(fetched);
                    state.loaded_at = Some(now);
                    state.fetch_err = None;
                }
                Err(err) => {
                    state.fetch_err = Some(err);
                }
            }
            known = state.keys.as_ref().and_then(|map| map.get(key_id)).cloned();
        }

        if let Some(key) = known {
            return Ok(key);
        }
        if let Some(err) = &state.fetch_err {
            return Err(ApplicationTokenError::KeysUnavailable(err.clone()));
        }
        Err(ApplicationTokenError::Refused(
            "token signing key is not published".to_owned(),
        ))
    }

    fn fetch(&self) -> std::result::Result<HashMap<String, RsaPublicKeyMaterial>, String> {
        let request = HttpRequest {
            method: Method::Get,
            url: self.url.clone(),
            headers: vec![("Accept", "application/json".to_owned())],
            body: None,
            timeout: None,
        };
        let response = self.transport.send(&request).map_err(|err| err.message())?;
        if response.status != 200 {
            return Err(format!("JWKS answered HTTP {}", response.status));
        }
        if response.body.len() > MAX_JWKS_RESPONSE_BYTES {
            return Err("JWKS response exceeds 1 MiB limit".to_owned());
        }
        let set: JwkSet =
            serde_json::from_slice(&response.body).map_err(|err| format!("decode JWKS: {err}"))?;
        let mut keys = HashMap::with_capacity(set.keys.len());
        for jwk in set.keys {
            if let Some(material) = jwk.rsa_signing_key() {
                keys.insert(jwk.kid, material);
            }
        }
        if keys.is_empty() {
            return Err("JWKS has no RSA signing keys".to_owned());
        }
        Ok(keys)
    }
}

fn elapsed_at_least(now: SystemTime, earlier: SystemTime, threshold: Duration) -> bool {
    now.duration_since(earlier)
        .is_ok_and(|elapsed| elapsed >= threshold)
}

#[derive(Deserialize)]
struct JwkSet {
    #[serde(default, deserialize_with = "null_as_empty")]
    keys: Vec<ApplicationJwk>,
}

#[derive(Deserialize)]
struct ApplicationJwk {
    #[serde(default)]
    kty: String,
    #[serde(default)]
    kid: String,
    #[serde(default, rename = "use")]
    key_use: String,
    #[serde(default)]
    n: String,
    #[serde(default)]
    e: String,
}

impl ApplicationJwk {
    fn rsa_signing_key(&self) -> Option<RsaPublicKeyMaterial> {
        if self.kty != "RSA"
            || self.kid.is_empty()
            || (!self.key_use.is_empty() && self.key_use != "sig")
        {
            return None;
        }
        let modulus = URL_SAFE_NO_PAD.decode(&self.n).ok()?;
        let exponent = URL_SAFE_NO_PAD.decode(&self.e).ok()?;
        if modulus.len() < 256 || exponent.is_empty() || exponent.len() > 4 {
            return None;
        }
        Some(RsaPublicKeyMaterial {
            n: modulus,
            e: exponent,
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn audience_group_matches_go_canonical_derivation() {
        let env = "01a104c3-fd1a-7f1e-8cf4-442b200c62dc";
        let long = "meridian-clinical-records-application-audience-for-staff-portal";
        let want =
            format!("custd-group-{env}-meridian-clinical-records-application-audience-f-b20dcd93");
        assert_eq!(application_audience_group(env, long), want);
        assert_eq!(
            application_audience_group(&env.to_uppercase(), "meridian-api"),
            format!("custd-group-{env}-meridian-api")
        );
    }
}

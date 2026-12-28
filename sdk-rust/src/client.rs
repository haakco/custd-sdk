use std::cell::RefCell;
use std::collections::HashMap;
use std::fmt;
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use base64::Engine;
use base64::engine::general_purpose::STANDARD as BASE64_STANDARD;
use serde::de::DeserializeOwned;
use serde::{Deserialize, Serialize};

use crate::app::{AppClient, ApplicationAuthorityDecision, ApplicationAuthorityRequest};
use crate::transport::{
    HttpRequest, HttpResponse, HttpStream, Method, Transport, UreqTransport, form_body,
    is_secure_or_local_http, percent_encode,
};
use crate::{ApiError, Error, Problem, Result, SDK_IDENTITY};

/// Environment variable naming the Custd API base URL.
pub const ENV_CUSTD_API_URL: &str = "CUSTD_API_URL";
/// Environment variable naming the OAuth2 token endpoint URL.
pub const ENV_CUSTD_TOKEN_URL: &str = "CUSTD_TOKEN_URL";
/// Environment variable naming the API audience requested when minting server tokens.
pub const ENV_CUSTD_API_AUDIENCE: &str = "CUSTD_API_AUDIENCE";
/// Environment variable naming the app server OAuth2 client ID.
pub const ENV_CUSTD_APP_CLIENT_ID: &str = "CUSTD_APP_CLIENT_ID";
/// Environment variable naming the app server OAuth2 client secret.
pub const ENV_CUSTD_APP_CLIENT_SECRET: &str = "CUSTD_APP_CLIENT_SECRET";
/// Environment variable naming the Custd project environment UUID.
pub const ENV_CUSTD_ENVIRONMENT_ID: &str = "CUSTD_ENVIRONMENT_ID";
/// Optional environment variable naming the Custd sign-in issuer URL.
pub const ENV_CUSTD_ISSUER: &str = "CUSTD_ISSUER";
/// Optional environment variable naming the application token carrier audience.
pub const ENV_CUSTD_APPLICATION_AUDIENCE: &str = "CUSTD_APPLICATION_AUDIENCE";
/// Optional environment variable naming the native application token audience.
pub const ENV_CUSTD_APPLICATION_NATIVE_AUDIENCE: &str = "CUSTD_APPLICATION_NATIVE_AUDIENCE";
/// Optional environment variable naming the server error capture write key.
pub const ENV_CUSTD_ERROR_WRITE_KEY: &str = "CUSTD_ERROR_WRITE_KEY";

const REQUIRED_ENV_VARS: [&str; 6] = [
    ENV_CUSTD_API_URL,
    ENV_CUSTD_TOKEN_URL,
    ENV_CUSTD_API_AUDIENCE,
    ENV_CUSTD_APP_CLIENT_ID,
    ENV_CUSTD_APP_CLIENT_SECRET,
    ENV_CUSTD_ENVIRONMENT_ID,
];

/// Proactive refresh window: cached OAuth2 access tokens are refreshed 30 seconds before expiry.
const OAUTH_TOKEN_REFRESH_LEEWAY: Duration = Duration::from_secs(30);
const DEFAULT_OAUTH_TOKEN_EXPIRES_IN_SECS: u64 = 300;

type InstantClock = Arc<dyn Fn() -> Instant + Send + Sync>;

/// OAuth2 `client_credentials` configuration used by a server to authenticate with Custd.
#[derive(Clone, PartialEq, Eq)]
pub struct ClientCredentials {
    pub token_url: String,
    pub client_id: String,
    pub client_secret: String,
    pub audience: Option<String>,
    pub scopes: Vec<String>,
}

impl fmt::Debug for ClientCredentials {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.debug_struct("ClientCredentials")
            .field("token_url", &self.token_url)
            .field("client_id", &self.client_id)
            .field("client_secret", &"<redacted>")
            .field("audience", &self.audience)
            .field("scopes", &self.scopes)
            .finish()
    }
}

/// Parsed Custd runtime environment variables read by [`CustdClient::from_environment`] and
/// [`CustdClient::from_environment_map`]. Secret values are always redacted in [`fmt::Debug`].
#[derive(Clone, PartialEq, Eq)]
pub struct CustdEnvironment {
    pub api_url: String,
    pub token_url: String,
    pub api_audience: String,
    pub app_client_id: String,
    pub app_client_secret: String,
    pub environment_id: String,
    pub issuer: Option<String>,
    pub application_audience: Option<String>,
    pub application_native_audience: Option<String>,
    pub error_write_key: Option<String>,
}

impl fmt::Debug for CustdEnvironment {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.debug_struct("CustdEnvironment")
            .field("api_url", &self.api_url)
            .field("token_url", &self.token_url)
            .field("api_audience", &self.api_audience)
            .field("app_client_id", &self.app_client_id)
            .field("app_client_secret", &"<redacted>")
            .field("environment_id", &self.environment_id)
            .field("issuer", &self.issuer)
            .field("application_audience", &self.application_audience)
            .field(
                "application_native_audience",
                &self.application_native_audience,
            )
            .field(
                "error_write_key",
                &self.error_write_key.as_ref().map(|_| "<redacted>"),
            )
            .finish()
    }
}

struct CachedOAuthToken {
    access_token: String,
    expires_at: Instant,
}

struct OAuthTokenSource {
    credentials: ClientCredentials,
    transport: Arc<dyn Transport>,
    clock: InstantClock,
    cache: Mutex<Option<CachedOAuthToken>>,
}

#[derive(Deserialize)]
struct OAuthTokenResponse {
    #[serde(default)]
    access_token: String,
    #[serde(default)]
    expires_in: Option<u64>,
}

impl OAuthTokenSource {
    fn new(
        credentials: ClientCredentials,
        transport: Arc<dyn Transport>,
        clock: InstantClock,
    ) -> Self {
        Self {
            credentials,
            transport,
            clock,
            cache: Mutex::new(None),
        }
    }

    fn access_token(&self) -> Result<String> {
        let mut cache = self.cache.lock().unwrap_or_else(|e| e.into_inner());
        let now = (self.clock)();
        if let Some(cached) = cache.as_ref()
            && now
                .checked_add(OAUTH_TOKEN_REFRESH_LEEWAY)
                .is_some_and(|threshold| threshold < cached.expires_at)
        {
            return Ok(cached.access_token.clone());
        }

        let minted = self.mint_token(now)?;
        let token = minted.access_token.clone();
        *cache = Some(minted);
        Ok(token)
    }

    fn mint_token(&self, now: Instant) -> Result<CachedOAuthToken> {
        let mut fields: Vec<(&str, String)> = vec![("grant_type", "client_credentials".to_owned())];
        if let Some(audience) = self
            .credentials
            .audience
            .as_deref()
            .map(str::trim)
            .filter(|a| !a.is_empty())
        {
            fields.push(("audience", audience.to_owned()));
        }
        let scope = self
            .credentials
            .scopes
            .iter()
            .map(String::as_str)
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .collect::<Vec<_>>()
            .join(" ");
        if !scope.is_empty() {
            fields.push(("scope", scope));
        }

        let borrowed: Vec<(&str, &str)> = fields.iter().map(|(k, v)| (*k, v.as_str())).collect();
        let basic_credentials = format!(
            "{}:{}",
            percent_encode(&self.credentials.client_id),
            percent_encode(&self.credentials.client_secret)
        );
        let auth_header = format!("Basic {}", BASE64_STANDARD.encode(basic_credentials));

        let request = HttpRequest {
            method: Method::Post,
            url: self.credentials.token_url.clone(),
            headers: vec![
                ("Accept", "application/json".to_owned()),
                (
                    "Content-Type",
                    "application/x-www-form-urlencoded".to_owned(),
                ),
                ("Authorization", auth_header),
                ("X-Custd-Sdk", SDK_IDENTITY.to_owned()),
            ],
            body: Some(form_body(&borrowed)),
            timeout: None,
        };

        let response = execute(self.transport.as_ref(), &request)?;
        let parsed: OAuthTokenResponse = decode(&response.body)?;
        if parsed.access_token.trim().is_empty() {
            return Err(Error::InvalidResponse(
                "OAuth token response missing access_token".to_owned(),
            ));
        }
        let expires_in = parsed
            .expires_in
            .unwrap_or(DEFAULT_OAUTH_TOKEN_EXPIRES_IN_SECS);
        let expires_at = now
            .checked_add(Duration::from_secs(expires_in))
            .unwrap_or(now);
        Ok(CachedOAuthToken {
            access_token: parsed.access_token,
            expires_at,
        })
    }
}

#[derive(Clone)]
enum AuthProvider {
    Static(String),
    ClientCredentials(Arc<OAuthTokenSource>),
}

impl AuthProvider {
    fn access_token(&self) -> Result<String> {
        match self {
            Self::Static(token) => Ok(token.clone()),
            Self::ClientCredentials(source) => source.access_token(),
        }
    }
}

/// The signed-in Custd API: measurement projects, observations, estimates and forecasts.
///
/// `base_url` is the API origin, for example `https://api.custd.com`; credentials may be a static
/// bearer token ([`CustdClient::new`]) or OAuth2 `client_credentials`
/// ([`CustdClient::with_client_credentials`] / [`CustdClient::from_environment`]).
#[derive(Clone)]
pub struct CustdClient {
    base_url: String,
    auth: AuthProvider,
    acting_company: Option<String>,
    owning_user: Option<String>,
    environment: Option<Arc<CustdEnvironment>>,
    pub(crate) transport: Arc<dyn Transport>,
}

impl CustdClient {
    /// Builds a client authenticating every request with a static bearer token.
    pub fn new(base_url: impl Into<String>, access_token: impl Into<String>) -> Self {
        Self {
            base_url: trim_base_url(base_url.into()),
            auth: AuthProvider::Static(access_token.into()),
            acting_company: None,
            owning_user: None,
            environment: None,
            transport: Arc::new(UreqTransport::new()),
        }
    }

    /// Builds a client that mints and caches OAuth2 `client_credentials` access tokens behind a
    /// `Mutex`, proactively refreshing 30 seconds before `expires_in`.
    pub fn with_client_credentials(
        base_url: impl Into<String>,
        credentials: ClientCredentials,
    ) -> Result<Self> {
        let transport: Arc<dyn Transport> = Arc::new(UreqTransport::new());
        Self::with_client_credentials_and_transport(
            base_url,
            credentials,
            transport,
            Arc::new(Instant::now),
        )
    }

    pub(crate) fn with_client_credentials_and_transport(
        base_url: impl Into<String>,
        credentials: ClientCredentials,
        transport: Arc<dyn Transport>,
        clock: InstantClock,
    ) -> Result<Self> {
        let base_url = trim_base_url(base_url.into().trim().to_owned());
        if base_url.is_empty() || !is_secure_or_local_http(&base_url) {
            return Err(Error::InvalidInput(
                "base URL must use https unless it targets localhost".to_owned(),
            ));
        }
        let token_url = credentials.token_url.trim().to_owned();
        if token_url.is_empty() || !is_secure_or_local_http(&token_url) {
            return Err(Error::InvalidInput(
                "token URL must use https unless it targets localhost".to_owned(),
            ));
        }
        let client_id = credentials.client_id.trim().to_owned();
        let client_secret = credentials.client_secret.trim().to_owned();
        if client_id.is_empty() || client_secret.is_empty() {
            return Err(Error::InvalidInput(
                "OAuth client credentials require non-empty client_id and client_secret".to_owned(),
            ));
        }

        let normalized = ClientCredentials {
            token_url,
            client_id,
            client_secret,
            audience: credentials
                .audience
                .map(|a| a.trim().to_owned())
                .filter(|a| !a.is_empty()),
            scopes: credentials.scopes,
        };
        let source = Arc::new(OAuthTokenSource::new(
            normalized,
            Arc::clone(&transport),
            clock,
        ));
        Ok(Self {
            base_url,
            auth: AuthProvider::ClientCredentials(source),
            acting_company: None,
            owning_user: None,
            environment: None,
            transport,
        })
    }

    /// Reads Custd runtime variables from the process environment and returns a configured
    /// [`CustdClient`]. Fails with a single descriptive error listing every missing required
    /// variable.
    pub fn from_environment() -> Result<Self> {
        Self::from_environment_map(std::env::vars())
    }

    /// Reads Custd runtime variables from any key/value map or iterator and returns a configured
    /// [`CustdClient`]. Fails with a single descriptive error listing every missing required
    /// variable.
    pub fn from_environment_map<I, K, V>(vars: I) -> Result<Self>
    where
        I: IntoIterator<Item = (K, V)>,
        K: AsRef<str>,
        V: AsRef<str>,
    {
        let env = parse_environment_map(vars)?;
        let credentials = ClientCredentials {
            token_url: env.token_url.clone(),
            client_id: env.app_client_id.clone(),
            client_secret: env.app_client_secret.clone(),
            audience: Some(env.api_audience.clone()),
            scopes: Vec::new(),
        };
        let mut client = Self::with_client_credentials(env.api_url.clone(), credentials)?;
        client.environment = Some(Arc::new(env));
        Ok(client)
    }

    #[cfg(feature = "testing")]
    pub(crate) fn with_environment(mut self, environment: CustdEnvironment) -> Self {
        self.environment = Some(Arc::new(environment));
        self
    }

    /// Returns the client's API base URL (without trailing slash).
    pub fn base_url(&self) -> &str {
        &self.base_url
    }

    /// Returns the parsed [`CustdEnvironment`] when constructed from environment variables or a
    /// test fake.
    pub fn environment(&self) -> Option<&CustdEnvironment> {
        self.environment.as_deref()
    }

    /// Returns the configured Custd environment UUID when known.
    pub fn environment_id(&self) -> Option<&str> {
        self.environment
            .as_deref()
            .map(|env| env.environment_id.as_str())
    }

    /// Returns an [`AppClient`] façade grouping the server-side application capabilities
    /// (`files`, `notifications`, `realtime`, `processing`, `audit`, `usage`, authority checks,
    /// and offline token `verifier`).
    pub fn app(&self) -> AppClient {
        AppClient::new(self.clone())
    }

    /// Names the client company a system administrator acts for. Billing calls send it as the
    /// `companySlug` query, except the capacity offer call, which acts for no other company. The
    /// ingest cleanup-job routes read the tenant only from `X-Custd-Effective-Company`, and the
    /// server then requires an active support grant for that company. Other calls never send it.
    pub fn with_acting_company(mut self, company_slug: impl Into<String>) -> Self {
        self.acting_company = Some(company_slug.into());
        self
    }

    pub(crate) fn acting_company(&self) -> Option<&str> {
        self.acting_company.as_deref()
    }

    /// Names the platform user a machine credential acts for, who must be a member of its company.
    /// Custd refuses a machine credential without it on the hosted-app and auth-project routes. It is
    /// sent there as `X-Custd-Owning-User-UUID` and on no other call; a person never needs it.
    pub fn with_owning_user(mut self, user_uuid: impl Into<String>) -> Self {
        self.owning_user = Some(user_uuid.into());
        self
    }

    pub(crate) fn owning_user(&self) -> Option<&str> {
        self.owning_user.as_deref()
    }

    /// Checks current online authority for an application access token (`POST /oauth/authority-check`).
    ///
    /// Uses ONLY the supplied application access token as the `Authorization: Bearer` credential.
    /// Never mints or forwards this client's machine or static token.
    pub fn check_application_authority(
        &self,
        request: &ApplicationAuthorityRequest,
    ) -> Result<ApplicationAuthorityDecision> {
        if request.access_token.trim().is_empty() {
            return Err(Error::InvalidInput(
                "application access token is required".to_owned(),
            ));
        }
        if !is_secure_or_local_http(&self.base_url) {
            return Err(Error::InvalidInput(
                "base URL must use https unless it targets localhost".to_owned(),
            ));
        }

        let headers = vec![("Authorization", format!("Bearer {}", request.access_token))];
        let http_request = json_request(
            Method::Post,
            format!("{}/oauth/authority-check", self.base_url),
            headers,
            Some(request),
        )?;
        let response = execute(self.transport.as_ref(), &http_request)?;

        #[derive(Deserialize)]
        struct WireAuthorityDecision {
            authorized: Option<bool>,
            reason: Option<String>,
        }
        let wire: WireAuthorityDecision = decode(&response.body)?;
        let (Some(authorized), Some(reason)) = (wire.authorized, wire.reason) else {
            return Err(Error::InvalidResponse(
                "application authority decision requires authorized and reason".to_owned(),
            ));
        };
        Ok(ApplicationAuthorityDecision { authorized, reason })
    }

    /// Fetches a public (unauthenticated) path through this client's transport, for example
    /// downloading a private file via its signed grant token.
    pub(crate) fn fetch_unauthenticated(&self, path: &str) -> Result<HttpResponse> {
        let request = json_request(
            Method::Get,
            format!("{}{path}", self.base_url),
            Vec::new(),
            None::<&()>,
        )?;
        execute(self.transport.as_ref(), &request)
    }

    fn bearer_header(&self) -> Result<String> {
        Ok(format!("Bearer {}", self.auth.access_token()?))
    }

    pub(crate) fn call<T: DeserializeOwned>(
        &self,
        method: Method,
        path: &str,
        body: Option<&impl Serialize>,
    ) -> Result<T> {
        self.call_with_headers_and_timeout(method, path, &[], body, None)
    }

    /// [`CustdClient::call`] with a per-request timeout overriding the transport default.
    pub(crate) fn call_with_timeout<T: DeserializeOwned>(
        &self,
        method: Method,
        path: &str,
        body: Option<&impl Serialize>,
        timeout: Duration,
    ) -> Result<T> {
        self.call_with_headers_and_timeout(method, path, &[], body, Some(timeout))
    }

    /// [`CustdClient::call`] with extra request headers, such as [`IDEMPOTENCY_KEY`].
    pub(crate) fn call_with_headers<T: DeserializeOwned>(
        &self,
        method: Method,
        path: &str,
        extra: &[(&'static str, &str)],
        body: Option<&impl Serialize>,
    ) -> Result<T> {
        self.call_with_headers_and_timeout(method, path, extra, body, None)
    }

    fn call_with_headers_and_timeout<T: DeserializeOwned>(
        &self,
        method: Method,
        path: &str,
        extra: &[(&'static str, &str)],
        body: Option<&impl Serialize>,
        timeout: Option<Duration>,
    ) -> Result<T> {
        let mut headers = vec![("Authorization", self.bearer_header()?)];
        headers.extend(
            extra
                .iter()
                .map(|(name, value)| (*name, (*value).to_owned())),
        );
        let mut request = json_request(method, format!("{}{path}", self.base_url), headers, body)?;
        request.timeout = timeout;
        let response = execute(self.transport.as_ref(), &request)?;
        decode(&response.body)
    }

    /// Sends a non-JSON body (an image, a file, a multipart form) and returns the raw answer.
    pub(crate) fn send_bytes(
        &self,
        method: Method,
        path: &str,
        content: Option<(&str, Vec<u8>)>,
    ) -> Result<HttpResponse> {
        self.send_bytes_with_headers(method, path, &[], content)
    }

    /// [`CustdClient::send_bytes`] with extra request headers.
    pub(crate) fn send_bytes_with_headers(
        &self,
        method: Method,
        path: &str,
        extra: &[(&'static str, &str)],
        content: Option<(&str, Vec<u8>)>,
    ) -> Result<HttpResponse> {
        checked(self.exchange_bytes(method, path, extra, content)?)
    }

    /// Exchange bytes while retaining the body for endpoints with typed non-success answers.
    pub(crate) fn exchange_bytes(
        &self,
        method: Method,
        path: &str,
        extra: &[(&'static str, &str)],
        content: Option<(&str, Vec<u8>)>,
    ) -> Result<HttpResponse> {
        let mut headers = vec![("Authorization", self.bearer_header()?)];
        headers.extend(
            extra
                .iter()
                .map(|(name, value)| (*name, (*value).to_owned())),
        );
        let mut request = json_request(
            method,
            format!("{}{path}", self.base_url),
            headers,
            None::<&()>,
        )?;
        if let Some((content_type, bytes)) = content {
            request
                .headers
                .push(("Content-Type", content_type.to_owned()));
            request.body = Some(bytes);
        }
        self.transport
            .send(&request)
            .map_err(|error| error.into_error())
    }

    /// Sends a bodiless GET and returns the answer, whatever its status, with its body unread.
    pub(crate) fn open_stream(&self, path: &str) -> Result<HttpStream> {
        let headers = vec![("Authorization", self.bearer_header()?)];
        let request = json_request(
            Method::Get,
            format!("{}{path}", self.base_url),
            headers,
            None::<&()>,
        )?;
        let stream = self
            .transport
            .stream(&request)
            .map_err(|error| error.into_error())?;
        record_request_id(stream.header(REQUEST_ID_HEADER));
        Ok(stream)
    }

    /// Sends a bodiless GET and returns a success answer with its body unread. Any other answer
    /// is read whole and becomes [`Error::Api`], so a problem body never reaches a download.
    pub(crate) fn stream_get(&self, path: &str) -> Result<HttpStream> {
        let stream = self.open_stream(path)?;
        let status = stream.status;
        if (200..300).contains(&status) {
            return Ok(stream);
        }
        checked(stream.buffered().map_err(|error| error.into_error())?)?;
        Err(Error::InvalidResponse(format!(
            "a download answered HTTP {status}"
        )))
    }
}

fn parse_environment_map<I, K, V>(vars: I) -> Result<CustdEnvironment>
where
    I: IntoIterator<Item = (K, V)>,
    K: AsRef<str>,
    V: AsRef<str>,
{
    let map: HashMap<String, String> = vars
        .into_iter()
        .map(|(k, v)| (k.as_ref().to_owned(), v.as_ref().trim().to_owned()))
        .collect();

    let lookup =
        |name: &str| -> Option<String> { map.get(name).filter(|value| !value.is_empty()).cloned() };

    let missing: Vec<&str> = REQUIRED_ENV_VARS
        .iter()
        .copied()
        .filter(|name| lookup(name).is_none())
        .collect();
    if !missing.is_empty() {
        return Err(Error::InvalidInput(format!(
            "missing required Custd environment variable(s): {}",
            missing.join(", ")
        )));
    }

    Ok(CustdEnvironment {
        api_url: trim_base_url(lookup(ENV_CUSTD_API_URL).unwrap_or_default()),
        token_url: lookup(ENV_CUSTD_TOKEN_URL).unwrap_or_default(),
        api_audience: lookup(ENV_CUSTD_API_AUDIENCE).unwrap_or_default(),
        app_client_id: lookup(ENV_CUSTD_APP_CLIENT_ID).unwrap_or_default(),
        app_client_secret: lookup(ENV_CUSTD_APP_CLIENT_SECRET).unwrap_or_default(),
        environment_id: lookup(ENV_CUSTD_ENVIRONMENT_ID).unwrap_or_default(),
        issuer: lookup(ENV_CUSTD_ISSUER),
        application_audience: lookup(ENV_CUSTD_APPLICATION_AUDIENCE),
        application_native_audience: lookup(ENV_CUSTD_APPLICATION_NATIVE_AUDIENCE),
        error_write_key: lookup(ENV_CUSTD_ERROR_WRITE_KEY),
    })
}

/// The header that makes a retried write safe: a repeat with the same key returns the first answer.
pub(crate) const IDEMPOTENCY_KEY: &str = "Idempotency-Key";

/// The header that names the client company a system administrator acts for.
pub(crate) const ACTING_COMPANY: &str = "X-Custd-Effective-Company";

/// The header that names the platform user a machine credential acts for.
pub(crate) const OWNING_USER: &str = "X-Custd-Owning-User-UUID";

/// The headers that have a value.
pub(crate) fn given_headers<'a>(
    headers: &[(&'static str, Option<&'a str>)],
) -> Vec<(&'static str, &'a str)> {
    headers
        .iter()
        .filter_map(|(name, value)| value.filter(|v| !v.is_empty()).map(|v| (*name, v)))
        .collect()
}

/// A JSON call that carries no Custd bearer token: a public route, or one with its own key header.
pub(crate) fn call_public<T: DeserializeOwned>(
    base_url: &str,
    method: Method,
    path: &str,
    headers: Vec<(&'static str, String)>,
    body: Option<&impl Serialize>,
) -> Result<T> {
    let url = format!("{}{path}", trim_base_url(base_url.to_owned()));
    let request = json_request(method, url, headers, body)?;
    decode(&execute(&UreqTransport::new(), &request)?.body)
}

/// Reads a file from a public route.
pub(crate) fn fetch_public(base_url: &str, path: &str) -> Result<HttpResponse> {
    let url = format!("{}{path}", trim_base_url(base_url.to_owned()));
    let request = json_request(Method::Get, url, Vec::new(), None::<&()>)?;
    execute(&UreqTransport::new(), &request)
}

impl fmt::Debug for CustdClient {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        let auth_mode = match &self.auth {
            AuthProvider::Static(_) => "static:<redacted>",
            AuthProvider::ClientCredentials(_) => "client_credentials:<redacted>",
        };
        f.debug_struct("CustdClient")
            .field("base_url", &self.base_url)
            .field("auth", &auth_mode)
            .field("acting_company", &self.acting_company)
            .field("owning_user", &self.owning_user)
            .field("environment", &self.environment)
            .finish()
    }
}

pub(crate) fn trim_base_url(base_url: String) -> String {
    base_url.trim_end_matches('/').to_owned()
}

/// A JSON request carrying the SDK identity, plus the caller's credential headers.
pub(crate) fn json_request(
    method: Method,
    url: String,
    mut headers: Vec<(&'static str, String)>,
    body: Option<&impl Serialize>,
) -> Result<HttpRequest> {
    if !headers
        .iter()
        .any(|(name, _)| name.eq_ignore_ascii_case("Accept"))
    {
        headers.push(("Accept", "application/json".to_owned()));
    }
    headers.push(("X-Custd-Sdk", SDK_IDENTITY.to_owned()));
    let body = match body {
        Some(value) => {
            headers.push(("Content-Type", "application/json".to_owned()));
            Some(serde_json::to_vec(value).map_err(|e| Error::InvalidInput(e.to_string()))?)
        }
        None => None,
    };
    Ok(HttpRequest {
        method,
        url,
        headers,
        body,
        timeout: None,
    })
}

/// Sends one request. A 2xx or 304 answer is returned; anything else becomes [`Error::Api`].
pub(crate) fn execute(transport: &dyn Transport, request: &HttpRequest) -> Result<HttpResponse> {
    let response = transport
        .send(request)
        .map_err(|error| error.into_error())?;
    checked(response)
}

/// The response header carrying the server's request identifier.
const REQUEST_ID_HEADER: &str = "x-request-id";

/// The server-side identifiers of the answers [`record_metadata`] saw.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct ResponseMetadata {
    /// The last answer's `X-Request-Id`, refusals included; `None` when the server sent none.
    pub request_id: Option<String>,
}

thread_local! {
    static RECORDERS: RefCell<Vec<ResponseMetadata>> = const { RefCell::new(Vec::new()) };
}

/// Runs `call` and returns its result with the request ID of the last answer it received, so a
/// caller can quote the request the server logged without any method returning metadata:
///
/// ```no_run
/// # let client = custd_sdk::CustdClient::new("https://api.custd.com", "token");
/// let (policy, metadata) = custd_sdk::record_metadata(|| client.get_machine_access(None));
/// println!("{:?} {:?}", policy.is_ok(), metadata.request_id);
/// ```
///
/// Recording is per thread; nested calls record into the innermost one.
pub fn record_metadata<T>(call: impl FnOnce() -> T) -> (T, ResponseMetadata) {
    RECORDERS.with(|recorders| recorders.borrow_mut().push(ResponseMetadata::default()));
    struct Pop;
    impl Drop for Pop {
        fn drop(&mut self) {
            RECORDERS.with(|recorders| recorders.borrow_mut().pop());
        }
    }
    let pop = Pop;
    let result = call();
    let metadata =
        RECORDERS.with(|recorders| recorders.borrow().last().cloned().unwrap_or_default());
    drop(pop);
    (result, metadata)
}

fn record_request_id(request_id: Option<&str>) {
    let Some(request_id) = request_id.filter(|id| !id.is_empty()) else {
        return;
    };
    RECORDERS.with(|recorders| {
        if let Some(current) = recorders.borrow_mut().last_mut() {
            current.request_id = Some(request_id.to_owned());
        }
    });
}

/// A 2xx or 304 answer as is; anything else becomes [`Error::Api`].
/// Every answer's request ID is recorded for [`record_metadata`]; a refusal also carries it.
pub(crate) fn checked(response: HttpResponse) -> Result<HttpResponse> {
    let header = response.header(REQUEST_ID_HEADER).map(str::to_owned);
    record_request_id(header.as_deref());
    if (200..300).contains(&response.status) || response.status == 304 {
        return Ok(response);
    }
    let problem = serde_json::from_slice::<Problem>(&response.body).ok();
    let request_id = header
        .filter(|id| !id.is_empty())
        .or_else(|| problem.as_ref()?.trace_id.clone());
    Err(Error::Api(ApiError {
        status: response.status,
        problem: problem.map(Box::new),
        request_id,
    }))
}

pub(crate) fn decode<T: DeserializeOwned>(body: &[u8]) -> Result<T> {
    // A 204 has no body; the unit type stands for it.
    let body = if body.is_empty() {
        b"null".as_slice()
    } else {
        body
    };
    serde_json::from_slice(body).map_err(|error| Error::Decode(error.to_string()))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::transport::{HttpStream, TransportError};
    use std::sync::atomic::{AtomicUsize, Ordering};

    struct MockOAuthTransport {
        token_calls: AtomicUsize,
        api_auth_headers: Mutex<Vec<Option<String>>>,
        token_requests: Mutex<Vec<(Option<String>, String)>>,
        expires_in: u64,
    }

    impl Transport for MockOAuthTransport {
        fn send(&self, request: &HttpRequest) -> std::result::Result<HttpResponse, TransportError> {
            if request.url.ends_with("/oauth2/token") {
                let n = self.token_calls.fetch_add(1, Ordering::SeqCst) + 1;
                let auth = request
                    .headers
                    .iter()
                    .find(|(k, _)| k.eq_ignore_ascii_case("authorization"))
                    .map(|(_, v)| v.clone());
                let body = request
                    .body
                    .as_deref()
                    .map(|b| String::from_utf8_lossy(b).into_owned())
                    .unwrap_or_default();
                self.token_requests.lock().unwrap().push((auth, body));
                return Ok(HttpResponse {
                    status: 200,
                    headers: vec![("content-type".to_owned(), "application/json".to_owned())],
                    body: format!(
                        r#"{{"access_token":"minted-token-{n}","token_type":"Bearer","expires_in":{}}}"#,
                        self.expires_in
                    )
                    .into_bytes(),
                });
            }
            let auth = request
                .headers
                .iter()
                .find(|(k, _)| k.eq_ignore_ascii_case("authorization"))
                .map(|(_, v)| v.clone());
            self.api_auth_headers.lock().unwrap().push(auth);
            Ok(HttpResponse {
                status: 200,
                headers: vec![("content-type".to_owned(), "application/json".to_owned())],
                body: br#"{"recorded":1,"duplicates":0}"#.to_vec(),
            })
        }

        fn stream(
            &self,
            _request: &HttpRequest,
        ) -> std::result::Result<HttpStream, TransportError> {
            Err(TransportError::Failed("unused".to_owned()))
        }
    }

    #[test]
    fn oauth_client_credentials_caches_and_refreshes_30s_before_expiry() {
        let base = Instant::now();
        let clock_now = Arc::new(Mutex::new(base));
        let clock_ref = Arc::clone(&clock_now);
        let transport = Arc::new(MockOAuthTransport {
            token_calls: AtomicUsize::new(0),
            api_auth_headers: Mutex::new(Vec::new()),
            token_requests: Mutex::new(Vec::new()),
            expires_in: 120,
        });

        let client = CustdClient::with_client_credentials_and_transport(
            "https://api.custd.test",
            ClientCredentials {
                token_url: "https://login.custd.test/oauth2/token".to_owned(),
                client_id: "srv-1".to_owned(),
                client_secret: "top-secret-value".to_owned(),
                audience: Some("custd".to_owned()),
                scopes: vec!["apps.files.write".to_owned(), "apps.audit.write".to_owned()],
            },
            Arc::clone(&transport) as Arc<dyn Transport>,
            Arc::new(move || *clock_ref.lock().unwrap()),
        )
        .unwrap();

        // Debug redacts client_secret.
        assert!(!format!("{client:?}").contains("top-secret-value"));

        let batch = crate::AppUsageBatch::default();
        // Call 1 at t=0 -> mints token 1 (expires at t=120).
        client.record_app_usage("demo", &batch).unwrap();
        // Call 2 at t=89s -> still > 30s before expiry -> reuses token 1.
        *clock_now.lock().unwrap() = base + Duration::from_secs(89);
        client.record_app_usage("demo", &batch).unwrap();
        assert_eq!(transport.token_calls.load(Ordering::SeqCst), 1);

        // Call 3 at t=90s (exact 30s before expiry) -> proactively refreshes to token 2.
        *clock_now.lock().unwrap() = base + Duration::from_secs(90);
        client.record_app_usage("demo", &batch).unwrap();
        assert_eq!(transport.token_calls.load(Ordering::SeqCst), 2);

        let headers = transport.api_auth_headers.lock().unwrap();
        assert_eq!(
            *headers,
            vec![
                Some("Bearer minted-token-1".to_owned()),
                Some("Bearer minted-token-1".to_owned()),
                Some("Bearer minted-token-2".to_owned()),
            ]
        );

        let token_reqs = transport.token_requests.lock().unwrap();
        assert!(
            token_reqs[0]
                .0
                .as_deref()
                .is_some_and(|h| h.starts_with("Basic "))
        );
        assert!(token_reqs[0].1.contains("grant_type=client_credentials"));
        assert!(token_reqs[0].1.contains("audience=custd"));
        assert!(
            token_reqs[0]
                .1
                .contains("scope=apps.files.write%20apps.audit.write")
        );
    }
}

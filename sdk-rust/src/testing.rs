//! In-memory fake Custd server for deterministic offline tests of Rust applications using
//! [`CustdClient`], [`crate::AppClient`], and [`crate::ApplicationTokenVerifier`].
//!
//! [`FakeCustd`] requires zero external network calls or extra dependencies: it embeds two
//! dev/test-only RSA-2048 keypairs to mint real RS256 application access tokens and serve a
//! matching JWKS, implements in-memory state for authority checks, files, notifications, realtime
//! live updates, audit, and usage, and fails closed with [`UnsupportedFakeRoute`] naming the
//! HTTP method and path on any unsupported route.

use std::collections::{BTreeMap, HashMap};
use std::io::Cursor;
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

use base64::Engine;
use base64::engine::general_purpose::{STANDARD as BASE64_STANDARD, URL_SAFE_NO_PAD};
use ring::digest::{SHA256, digest};
use ring::rand::SystemRandom;
use ring::signature::{RSA_PKCS1_SHA256, RsaKeyPair};
use serde::Serialize;
use serde_json::{Value, json};
use url::Url;

use crate::application_token_verifier::{
    ApplicationTokenVerifier, ApplicationTokenVerifierConfig, application_audience_group,
    encode_hex,
};
use crate::client::{ClientCredentials, CustdClient, CustdEnvironment};
use crate::testing_steps_2_to_6::{FakeClock, FakeSteps2To6State};
use crate::transport::{HttpRequest, HttpResponse, HttpStream, Method, Transport, TransportError};
use crate::{
    AppAuditEvent, AppAuditEventBatch, AppAuditOutcome, AppFileGrant, AppFileGrantRequest,
    AppFileIdempotencyLookupResponse, AppFileIdempotencyMatch, AppFileList, AppFileQuotaRequest,
    AppFileRecord, AppFileUsage, AppNotificationCancelRequest, AppNotificationCancelResult,
    AppNotificationDeliveryStatus, AppNotificationSendRequest, AppNotificationSendResult,
    AppNotificationTemplate, AppNotificationTemplateList, AppNotificationTemplatePreviewRequest,
    AppPrincipalAuthorityDecision, AppPrincipalAuthorityRequest, AppProcessingStatus,
    AppRealtimeChange, AppRealtimeGrant, AppRealtimeGrantRequest, AppRealtimeLimits,
    AppRealtimePublishBatch, AppRealtimePublishResult, AppRealtimeState, AppRealtimeStatus,
    AppRealtimeWindowCounts, AppUsageBatch, AppUsageFact, AppWriteResult,
    ApplicationAuthorityDecision, ApplicationAuthorityRequest, AuditEvent, AuditEventOutcome,
    AuditListCursor, AuditListResponse, CapturedMessage, ClearCapturedMessagesResult,
    CreateAppNotificationTemplateRequest, ListCapturedMessagesResponse,
    LookupIdempotencyKeysRequest, OrgMember, RenderedAppNotificationTemplate, UsageResponse,
    UsageRow, UsageTotal,
};

pub use crate::error::UnsupportedFakeRoute;

/// Default API base URL used by [`FakeCustd`].
pub const FAKE_CUSTD_API_URL: &str = "https://api.custd.test";
/// Default sign-in issuer URL used by [`FakeCustd`].
pub const FAKE_CUSTD_ISSUER: &str = "https://login.custd.test";
/// Default environment UUID used by [`FakeCustd`].
pub const FAKE_CUSTD_ENVIRONMENT_ID: &str = "01950000-0000-7000-8000-000000000001";
/// Default application carrier audience used by [`FakeCustd`].
pub const FAKE_CUSTD_APPLICATION_AUDIENCE: &str = "fake-app-api";
/// Default OAuth2 API audience used by [`FakeCustd`].
pub const FAKE_CUSTD_API_AUDIENCE: &str = "custd";

// Dev/test-only RSA-2048 PKCS#8 DER fixtures for FakeCustd offline RS256 token signing.
// Never used for real credentials or production environments.
const TEST_RSA_KEY_1_B64: &str = concat!(
    "MIIEvQIBADANBgkqhkiG9w0BAQEFAASCBKcwggSjAgEAAoIBAQC+Fn72uNcqcH8cMlXBiKIvw6Vz9gY0+iu2SMTkNMJ7",
    "5fztscmL8jb0zwBL6H/UqlSfaYWV/wR6XsKk/voQCHLPHk/kCsCGjPkoOr/gCiuoVQJeT3Xd8DOVQRhAi78o2bHqxEF/",
    "RWdpayiBFTrpHPrus8Tn3URIMIW8raiA1fGIJp2uX02GXiIjr6Bk/WajkooAK1dd3VVvhfeXmr7TkueuRZJz0XwzpTcw",
    "xWq+JBZYyMDycw1HgYShwqLJ/B/PsEmkkpv7fpEjPqlQI3znKqzSXhuFZiCEvGq9cPxzf8U/V4PathicPxcqWw5xNPHu",
    "1o/EgD+EhFUC/fUcmLfqSGYJAgMBAAECggEACQKN2i1mLtO8WqkukKHIKHdRZ4KJ4qrYw+cwGfU/zSDYWDeyY+G1EJhN",
    "OcvemCjm6PAd/7Eo8QLT15vwzvUvjw52XxHuu3WBfaCcl43QTZuuz6rN+e6YsnCufxoO2nrk4YKwQaGX7aDd8VjWNfLL",
    "psS6uKU947QVFWTKf9PydJosMViVl+/pEdKUcMJdn/h/McEHpI7cjixM5hFoxb8aC3qokDi9EMlHz7jKVNZZXfSs+saQ",
    "Hs14SvhM9AISYNh7LxdOLhsmhGvUPaHpf7JZyQrxE8ZzxV1ehLegHDrYb5/CZmpI6SrIog8j4k4amT3/im2rcg9K/Zgp",
    "IGk7cMgrpwKBgQD9sGAQUgNHXWEQynLEElrDRv8k5IhJynlOQHA6tCsESCOk3tLe56+wehqel4TSGm9KuIoSINr5xuW0",
    "tfxiVRE71mKWF5GQsQnTSy9QhXy1QxvQP+P/z+IdWSoZpKU/ThlS9UiBZdAnTvZ3i9+q/1y/WfLQTpXRzWIImIwiXjxh",
    "owKBgQC/0cwj5Lo4vYk/cL0VpiwXpfwIL3Wwau3/rmU6h94HElOur1rar6b3ic8arFr8cqGKO7AELBwVmmHxWouPN3os",
    "Myx62jAUG+Jz/FfPmdYr1vg+G+8odFTz9ILsNvu5xaizTS6JsSsPhl0ZbOGuVR30ADdOpOH8jN/NkuUNjekMYwKBgAN/",
    "01NmTjVFzHj20e5ycl4PNKXFoTujV1kE+odUxOMiO5uilzYL7Bh7FrLpVCOxyac2NHFbkqmvXKvJdtnEYqB4rJN1b8SX",
    "LJOFjfmGXdoCOvf8aaC1tWDCQhpocv8UjLTgPUfLp7tjE3NCsqshKp5ZF0hYTSi/tIJ52DUBJ8QRAoGBALdzmH9Dg248",
    "pwSLd+s6j7TWRCI38aCVw6TiT2IZCxlMR8grYQMBNvhLTk0+RY5mu2QPDZoP7ZQjoERJymtgLXIURxf/kDfLK1quHfUo",
    "NZKb97K+2I2iJJVkZcowE7Np/Jvu1vFNBdfFM0jbv0MRmKIBiuOmAZOdz3U2ZeX+sMHtAoGAdyNK/GAbhf1iXJIXGT5S",
    "1ixsW3UxT6Ak4tP937eLXZp/+cq/2+b25W3t94uC9+WrouSRh42lsl4+m7VH7zAlEBulC6facLUDqyAJ/sHu+BlLbAXJ",
    "3fqbIRbS7Hs3yHKYxxBeGvRmYzfTsURi+xm2NnGtdZImPGn4eIZHdupuSjc="
);

const TEST_RSA_KEY_2_B64: &str = concat!(
    "MIIEvgIBADANBgkqhkiG9w0BAQEFAASCBKgwggSkAgEAAoIBAQDurnRWOkT2UPc2EQxFihGc+/wKbnQF0eAcD/BORwQ9",
    "FTbeYZpaBz/gD6PGuRwYAKZyW5eI2LArqOZlSpf+eatRvVMAQrnhYdKoEQYlSwTap//NpoMm1M9B1G03YBDuQuTanF7t",
    "AXweOe6P9Nx6siWw9OhRyad8hJFjoWKJK6yPQPFMpuLtnaEn33pgB8Wp6idisSQuyqeCj8erFCvhhYjoR/Z3SmfrMhSZ",
    "lO+nSQuVlJLQ4shGxdB4CwjYmbad7vimOsiQGvfShfY/F7EB0fU4PrIYXkuBjjxSkyA9m9fCBzPQLTqGaAUWYQgiNeNB",
    "n2TwexTTuatDUfnilxy7NqMxAgMBAAECggEAD6rn/BkLGdgqwiPQWGg9y75GxzCE8TTbrzvknF7RCmlwFpz1kt9S9BRS",
    "veK8016Hjo4wnk0LE3Kc3R1OaOf3tP/miOfYZ9ESEPI9IwmPogLRKeC6Tzw89qdJHA90TQ+bEjadjJVCXoGTBWQfbPZw",
    "vvL0pRnFosjY+l9HppV1WFnciTDekQe0S+ZPKeEYXQmwCYFk3NmgI2wHlSUh5puXT9fHToTjYiUqd8/OYvh/nNXABsoV",
    "KdtVKFnPlfqAfLLjZ9RBsaZ9Jy1QBldX8pPF3k3L+sHMYqlBTWrzL3Ajv4kUyvxTWgC5aIItY7rge6xFqjM7Yke4wMhf",
    "QmptcfEFgQKBgQD37yaUKbWDp6uaJAOYUTCmg+udoHSlHwnWWYMJlwpiUoXaC3SMyyKX20udjoMVvIzLyO7yG4lzycIF",
    "NQnrt8QdZ2Lqjk/1y83WncvPbU4GTsYCNi/KHCewKEonsB0c+cGm53BlnuaKWRE4YXauBXY/m7Ch1Z24v9u4su6+CLEZ",
    "iQKBgQD2cj6+w4iWNHkys0DcK7vwUNI8/ZXcetcM+qTT/rL5J7laxF7Y6+ZFlNpjMEkUWum8DLThepbAq/dfxMLw6Yl3",
    "d/2BD/HguNspSnQXQqZrwOhOQj1QdC4EkVYlR2+LUJzjMMs2W4pSUfxE/NVU+qhpYR1tTxeZ79Et2+PiqZFaaQKBgQDq",
    "mzPIM4d84uXwX2+/a+Q7TM1hRHnb3XjziZQDORcsXqYl430P1RAQ3gO5PScxJE+eba4dDo2MMTgUsVGH6UX8BN6G0M88",
    "6PMHyB0ZVHbmZRfc8+VYvDeZ6yXwVCfYSUVDZ/DlV+0SsKEo1qD0nlp8ahhDqt0p+vIw3bAnxhW+8QKBgQCABQDLH8/I",
    "FyIOUEeVF7LdN16/CAvdKIKl313YMirOevAyUmfiz0gjRRvdAqwzwrZAVWlw57mABNTQDuolM2uRf+dUL/A6CEzwuhhs",
    "LNc+iksivA4VyQROoyDY5K7w88NL0YD+j7be5G/jdmNrbXomo6ghrEBaWtWSuPM8P1GeYQKBgAEm2CETP/WAH6drP8Qo",
    "HIfaZbU1BfnsbTmZL1NWNWbt/e2roxehsLFNI4A/3jPGKqlCendI8lklmhbvRZ2aAGDY6H4wOsbOEtT7XUQgUifSeFRa",
    "NPYpjyN/FHIHVpOWV4hV9DaHInAvA3DS9Ee26DywCL1a96bJxKvPahq4H4Ie"
);

/// Configuration for [`FakeCustd`].
#[derive(Debug, Clone)]
pub struct FakeCustdConfig {
    pub api_url: String,
    pub issuer: String,
    pub environment_id: String,
    pub application_audience: String,
    pub api_audience: String,
}

impl Default for FakeCustdConfig {
    fn default() -> Self {
        Self {
            api_url: FAKE_CUSTD_API_URL.to_owned(),
            issuer: FAKE_CUSTD_ISSUER.to_owned(),
            environment_id: FAKE_CUSTD_ENVIRONMENT_ID.to_owned(),
            application_audience: FAKE_CUSTD_APPLICATION_AUDIENCE.to_owned(),
            api_audience: FAKE_CUSTD_API_AUDIENCE.to_owned(),
        }
    }
}

/// Parameters for [`FakeCustd::mint_token`].
#[derive(Debug, Clone)]
pub struct FakeTokenOptions {
    pub subject: String,
    pub organisation_id: String,
    pub role: String,
    pub roles: Vec<String>,
    pub permissions: Vec<String>,
    pub acr: Option<String>,
    pub amr: Vec<String>,
    pub auth_time: Option<SystemTime>,
    pub expires_in: Duration,
    pub not_before: Option<SystemTime>,
    pub environment_id: Option<String>,
    pub audience: Option<String>,
    pub issuer: Option<String>,
    pub extra_groups: Vec<String>,
}

impl Default for FakeTokenOptions {
    fn default() -> Self {
        Self {
            subject: "01950000-0000-7000-8000-000000000101".to_owned(),
            organisation_id: "01950000-0000-7000-8000-000000000201".to_owned(),
            role: "member".to_owned(),
            roles: Vec::new(),
            permissions: Vec::new(),
            acr: None,
            amr: Vec::new(),
            auth_time: None,
            expires_in: Duration::from_secs(270),
            not_before: None,
            environment_id: None,
            audience: None,
            issuer: None,
            extra_groups: Vec::new(),
        }
    }
}

/// One HTTP request recorded by [`FakeCustd`].
#[derive(Debug, Clone)]
pub struct FakeRecordedRequest {
    pub method: String,
    pub path: String,
    pub url: String,
    pub headers: Vec<(String, String)>,
    pub body: Option<Vec<u8>>,
}

/// One stored file in [`FakeCustd`].
#[derive(Debug, Clone)]
pub struct FakeStoredFile {
    pub record: AppFileRecord,
    pub bytes: Vec<u8>,
    pub idempotency_key: Option<String>,
}

/// One notification sent through [`FakeCustd`].
#[derive(Debug, Clone)]
pub struct FakeSentNotification {
    pub app_slug: String,
    pub request: AppNotificationSendRequest,
    pub result: AppNotificationSendResult,
    pub cancelled: bool,
    pub created_at: String,
    /// When the captured copy of the message goes.
    pub expires_at: String,
    pub cancelled_at: Option<String>,
}

/// One realtime change published through [`FakeCustd`].
#[derive(Debug, Clone)]
pub struct FakePublishedRealtimeChange {
    pub app_slug: String,
    pub change: AppRealtimeChange,
    pub published_at: String,
}

/// One audit event recorded through [`FakeCustd`].
#[derive(Debug, Clone)]
pub struct FakeRecordedAuditEvent {
    pub app_slug: String,
    pub event: AppAuditEvent,
}

/// One usage fact recorded through [`FakeCustd`].
#[derive(Debug, Clone)]
pub struct FakeRecordedUsageFact {
    pub app_slug: String,
    pub fact: AppUsageFact,
}

struct SigningKeySlot {
    kid: String,
    pair: RsaKeyPair,
}

impl SigningKeySlot {
    fn from_base64(kid: &str, pkcs8_b64: &str) -> Self {
        let der = BASE64_STANDARD
            .decode(pkcs8_b64)
            .expect("embedded test RSA key must decode from base64");
        let pair =
            RsaKeyPair::from_pkcs8(&der).expect("embedded test RSA key must be valid PKCS#8");
        Self {
            kid: kid.to_owned(),
            pair,
        }
    }

    fn jwk(&self) -> Value {
        let (modulus, exponent) = parse_der_rsa_public_key(self.pair.public().as_ref())
            .expect("ring RSA public key DER must be a valid SEQUENCE of two INTEGERs");
        let n = URL_SAFE_NO_PAD.encode(modulus);
        let e = URL_SAFE_NO_PAD.encode(exponent);
        json!({
            "kty": "RSA",
            "kid": self.kid,
            "use": "sig",
            "alg": "RS256",
            "n": n,
            "e": e,
        })
    }

    fn sign_jwt(&self, claims: &Value) -> String {
        let header = json!({
            "alg": "RS256",
            "kid": self.kid,
            "typ": "JWT",
        });
        let header_b64 = URL_SAFE_NO_PAD.encode(serde_json::to_vec(&header).unwrap());
        let payload_b64 = URL_SAFE_NO_PAD.encode(serde_json::to_vec(claims).unwrap());
        let signing_input = format!("{header_b64}.{payload_b64}");
        let mut signature = vec![0u8; self.pair.public().modulus_len()];
        let rng = SystemRandom::new();
        self.pair
            .sign(
                &RSA_PKCS1_SHA256,
                &rng,
                signing_input.as_bytes(),
                &mut signature,
            )
            .expect("test RSA signing must succeed");
        format!("{signing_input}.{}", URL_SAFE_NO_PAD.encode(signature))
    }
}

struct FakeGrantEntry {
    org_id: String,
    file_id: String,
    disposition: String,
}

struct FakeState {
    config: FakeCustdConfig,
    keys: [SigningKeySlot; 2],
    active_key_index: usize,
    next_seq: u64,
    requests: Vec<FakeRecordedRequest>,
    withdrawn_tokens: HashMap<String, String>,
    principal_authority: HashMap<(String, String), (bool, String)>,
    files: HashMap<String, Vec<FakeStoredFile>>,
    file_grants: HashMap<String, FakeGrantEntry>,
    file_quotas: HashMap<String, (i64, i64)>,
    notifications: Vec<FakeSentNotification>,
    notification_templates: HashMap<String, Vec<AppNotificationTemplate>>,
    realtime_changes: Vec<FakePublishedRealtimeChange>,
    audit_events: Vec<FakeRecordedAuditEvent>,
    usage_facts: Vec<FakeRecordedUsageFact>,
    steps_2_to_6: FakeSteps2To6State,
}

impl FakeState {
    fn new(config: FakeCustdConfig) -> Self {
        Self {
            config,
            keys: [
                SigningKeySlot::from_base64("fake-key-1", TEST_RSA_KEY_1_B64),
                SigningKeySlot::from_base64("fake-key-2", TEST_RSA_KEY_2_B64),
            ],
            active_key_index: 0,
            next_seq: 1,
            requests: Vec::new(),
            withdrawn_tokens: HashMap::new(),
            principal_authority: HashMap::new(),
            files: HashMap::new(),
            file_grants: HashMap::new(),
            file_quotas: HashMap::new(),
            notifications: Vec::new(),
            notification_templates: HashMap::new(),
            realtime_changes: Vec::new(),
            audit_events: Vec::new(),
            usage_facts: Vec::new(),
            steps_2_to_6: FakeSteps2To6State::default(),
        }
    }

    fn next_id(&mut self, prefix: &str) -> String {
        let id = self.next_seq;
        self.next_seq += 1;
        format!("{prefix}-{id:06}")
    }

    fn clock(&self) -> &FakeClock {
        &self.steps_2_to_6.clock
    }

    fn active_key(&self) -> &SigningKeySlot {
        &self.keys[self.active_key_index]
    }

    fn jwks_json(&self) -> String {
        let set = json!({
            "keys": [self.active_key().jwk()]
        });
        serde_json::to_string(&set).expect("JWKS serialization must succeed")
    }
}

/// In-memory fake Custd server backed by a mockable [`Transport`].
#[derive(Clone)]
pub struct FakeCustd {
    state: Arc<Mutex<FakeState>>,
}

impl Default for FakeCustd {
    fn default() -> Self {
        Self::new()
    }
}

impl FakeCustd {
    /// Creates a fake Custd instance with default URLs and IDs.
    pub fn new() -> Self {
        Self::with_config(FakeCustdConfig::default())
    }

    /// Creates a fake Custd instance with custom URLs, environment ID, and audiences.
    pub fn with_config(config: FakeCustdConfig) -> Self {
        Self {
            state: Arc::new(Mutex::new(FakeState::new(config))),
        }
    }

    /// Sets every time this fake writes from `now`, in place of the system clock.
    #[must_use]
    pub fn with_clock(self, now: impl Fn() -> SystemTime + Send + Sync + 'static) -> Self {
        self.state.lock().unwrap().steps_2_to_6.clock = FakeClock(Arc::new(now));
        self
    }

    /// Returns a [`CustdClient`] wired directly to this in-memory fake (using OAuth2 client
    /// credentials against the fake's token endpoint and populated with environment metadata so
    /// `client.app().verifier()` works offline).
    pub fn client(&self) -> CustdClient {
        let cfg = self.state.lock().unwrap().config.clone();
        let token_url = format!("{}/oauth2/token", cfg.issuer.trim_end_matches('/'));
        let transport: Arc<dyn Transport> = Arc::new(FakeTransport {
            state: Arc::clone(&self.state),
        });
        let credentials = ClientCredentials {
            token_url: token_url.clone(),
            client_id: "fake-app-server".to_owned(),
            client_secret: "fake-app-secret".to_owned(),
            audience: Some(cfg.api_audience.clone()),
            scopes: Vec::new(),
        };
        let client = CustdClient::with_client_credentials_and_transport(
            cfg.api_url.clone(),
            credentials,
            transport,
            Arc::new(Instant::now),
        )
        .expect("FakeCustd default URLs must be valid");
        client.with_environment(CustdEnvironment {
            api_url: cfg.api_url,
            token_url,
            api_audience: cfg.api_audience,
            app_client_id: "fake-app-server".to_owned(),
            app_client_secret: "fake-app-secret".to_owned(),
            environment_id: cfg.environment_id,
            issuer: Some(cfg.issuer),
            application_audience: Some(cfg.application_audience),
            application_native_audience: None,
            error_write_key: None,
        })
    }

    /// Returns an [`ApplicationTokenVerifier`] backed directly by this fake's JWKS endpoint.
    pub fn verifier(&self) -> ApplicationTokenVerifier {
        let cfg = self.state.lock().unwrap().config.clone();
        let transport: Arc<dyn Transport> = Arc::new(FakeTransport {
            state: Arc::clone(&self.state),
        });
        ApplicationTokenVerifier::with_transport(
            ApplicationTokenVerifierConfig {
                issuer: cfg.issuer,
                audience: cfg.application_audience,
                environment_id: cfg.environment_id,
                ..ApplicationTokenVerifierConfig::default()
            },
            transport,
        )
        .expect("FakeCustd verifier config must be valid")
    }

    /// Returns the currently published JWKS JSON document matching the active signing key.
    pub fn jwks_json(&self) -> String {
        self.state.lock().unwrap().jwks_json()
    }

    /// Rotates the active signing key to the alternate embedded test RSA-2048 keypair (`fake-key-1`
    /// <-> `fake-key-2`) so tests can exercise offline JWKS rotation without restarts.
    pub fn rotate_signing_key(&self) -> String {
        let mut state = self.state.lock().unwrap();
        state.active_key_index = (state.active_key_index + 1) % state.keys.len();
        state.active_key().kid.clone()
    }

    /// Mints a real RS256-signed Custd application access token verifiable offline by
    /// [`ApplicationTokenVerifier`]. Also registers the principal as authorized unless explicitly
    /// overridden.
    pub fn mint_token(&self, options: &FakeTokenOptions) -> String {
        let mut state = self.state.lock().unwrap();
        let now_secs = state
            .clock()
            .now()
            .duration_since(UNIX_EPOCH)
            .unwrap_or_default()
            .as_secs() as i64;
        let issuer = options
            .issuer
            .clone()
            .unwrap_or_else(|| state.config.issuer.clone());
        let audience = options
            .audience
            .clone()
            .unwrap_or_else(|| state.config.application_audience.clone());
        let env_id = options
            .environment_id
            .clone()
            .unwrap_or_else(|| state.config.environment_id.clone());

        let mut groups = vec![application_audience_group(&env_id, &audience)];
        groups.extend(options.extra_groups.iter().cloned());

        let roles = if options.roles.is_empty() && !options.role.is_empty() {
            vec![options.role.clone()]
        } else {
            options.roles.clone()
        };

        let exp = now_secs + options.expires_in.as_secs() as i64;
        let nbf = options
            .not_before
            .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
            .map(|d| d.as_secs() as i64)
            .unwrap_or(now_secs);
        let auth_time = options
            .auth_time
            .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
            .map(|d| d.as_secs() as i64)
            .unwrap_or(0);

        let mut claims = json!({
            "iss": issuer,
            "sub": options.subject,
            "aud": [audience],
            "exp": exp,
            "iat": now_secs,
            "nbf": nbf,
            "ext": {
                "environment_id": env_id,
                "organisation_id": options.organisation_id,
                "principal_kind": "application",
                "application_principal_id": options.subject,
                "application_role": options.role,
                "application_roles": roles,
                "permissions": options.permissions,
                "groups": groups,
                "token_purpose": "application_access",
            }
        });
        if let Some(acr) = &options.acr {
            claims["acr"] = json!(acr);
        }
        if !options.amr.is_empty() {
            claims["amr"] = json!(options.amr);
        }
        if auth_time > 0 {
            claims["auth_time"] = json!(auth_time);
        }

        state
            .principal_authority
            .entry((options.organisation_id.clone(), options.subject.clone()))
            .or_insert_with(|| (true, "authorized".to_owned()));

        state.active_key().sign_jwt(&claims)
    }

    /// Marks an application access token as withdrawn so `POST /oauth/authority-check` returns
    /// `{ authorized: false, reason }`.
    pub fn withdraw_token(&self, token: impl Into<String>, reason: impl Into<String>) {
        self.state
            .lock()
            .unwrap()
            .withdrawn_tokens
            .insert(token.into(), reason.into());
    }

    /// Configures the online authority response for `(organisation_id, principal_id)` returned by
    /// `POST /api/v1/admin/apps/{slug}/principal-authority`.
    pub fn set_principal_authority(
        &self,
        organisation_id: impl Into<String>,
        principal_id: impl Into<String>,
        authorized: bool,
        reason: impl Into<String>,
    ) {
        self.state.lock().unwrap().principal_authority.insert(
            (organisation_id.into(), principal_id.into()),
            (authorized, reason.into()),
        );
    }

    /// Returns every HTTP request handled by this fake, oldest first.
    pub fn requests(&self) -> Vec<FakeRecordedRequest> {
        self.state.lock().unwrap().requests.clone()
    }

    /// Returns all currently stored files for `org_id`.
    pub fn files(&self, org_id: &str) -> Vec<FakeStoredFile> {
        self.state
            .lock()
            .unwrap()
            .files
            .get(org_id)
            .cloned()
            .unwrap_or_default()
    }

    /// Returns every notification sent through this fake, oldest first.
    pub fn sent_notifications(&self) -> Vec<FakeSentNotification> {
        self.state.lock().unwrap().notifications.clone()
    }

    /// Returns every realtime change published through this fake, oldest first.
    pub fn published_realtime_changes(&self) -> Vec<FakePublishedRealtimeChange> {
        self.state.lock().unwrap().realtime_changes.clone()
    }

    /// Returns every audit event recorded through this fake, oldest first.
    pub fn recorded_audit_events(&self) -> Vec<FakeRecordedAuditEvent> {
        self.state.lock().unwrap().audit_events.clone()
    }

    /// Returns every usage fact recorded through this fake, oldest first.
    pub fn recorded_usage_facts(&self) -> Vec<FakeRecordedUsageFact> {
        self.state.lock().unwrap().usage_facts.clone()
    }

    /// Puts a durable job in a status that only Custd's runner sets, such as `needs_attention`, so
    /// a test can retry it.
    ///
    /// # Panics
    ///
    /// Panics when the fake has no job with this id.
    pub fn set_job_status(&self, job_id: &str, status: &str) {
        let known = self
            .state
            .lock()
            .unwrap()
            .steps_2_to_6
            .set_job_status(job_id, status);
        assert!(known, "fake custd has no durable job {job_id}");
    }

    /// Seeds an organisation member for Steps 2–6 team tests.
    pub fn add_org_member(&self, org_id: &str, member: OrgMember) {
        self.state
            .lock()
            .unwrap()
            .steps_2_to_6
            .add_org_member(org_id, member);
    }
}

struct FakeTransport {
    state: Arc<Mutex<FakeState>>,
}

impl Transport for FakeTransport {
    fn send(&self, request: &HttpRequest) -> std::result::Result<HttpResponse, TransportError> {
        handle_fake_request(&self.state, request)
    }

    fn stream(&self, request: &HttpRequest) -> std::result::Result<HttpStream, TransportError> {
        let response = handle_fake_request(&self.state, request)?;
        Ok(HttpStream {
            status: response.status,
            headers: response.headers,
            body: Box::new(Cursor::new(response.body)),
        })
    }
}

fn handle_fake_request(
    state: &Arc<Mutex<FakeState>>,
    request: &HttpRequest,
) -> std::result::Result<HttpResponse, TransportError> {
    let parsed = Url::parse(&request.url)
        .map_err(|err| TransportError::Failed(format!("invalid fake URL: {err}")))?;
    let path = parsed.path().to_owned();
    let query: HashMap<String, String> = parsed
        .query_pairs()
        .map(|(k, v)| (k.into_owned(), v.into_owned()))
        .collect();
    let decoded_segments: Vec<String> = path
        .trim_matches('/')
        .split('/')
        .filter(|s| !s.is_empty())
        .map(percent_decode_segment)
        .collect();
    let segments: Vec<&str> = decoded_segments.iter().map(String::as_str).collect();

    let mut guard = state.lock().unwrap_or_else(|e| e.into_inner());
    guard.requests.push(FakeRecordedRequest {
        method: request.method.as_str().to_owned(),
        path: path.clone(),
        url: request.url.clone(),
        headers: request
            .headers
            .iter()
            .map(|(k, v)| ((*k).to_owned(), v.clone()))
            .collect(),
        body: request.body.clone(),
    });

    if refuses_application_user(
        &path,
        request_header(request, "authorization").unwrap_or(""),
    ) {
        return problem_response(401, "unauthorized", "caller token is invalid or withdrawn");
    }

    match (request.method, segments.as_slice()) {
        // --- Auth: JWKS, OAuth2 token, authority checks ---
        (Method::Get, [".well-known", "jwks.json"]) => Ok(HttpResponse {
            status: 200,
            headers: vec![("content-type".to_owned(), "application/json".to_owned())],
            body: guard.jwks_json().into_bytes(),
        }),
        (Method::Post, ["oauth2", "token"]) => {
            let token = guard.next_id("fake-server-token");
            json_response(
                200,
                &json!({
                    "access_token": token,
                    "token_type": "Bearer",
                    "expires_in": 3600
                }),
            )
        }
        (Method::Post, ["oauth", "authority-check"]) => handle_authority_check(&guard, request),
        (Method::Post, ["api", "v1", "admin", "apps", _, "principal-authority"])
        | (
            Method::Post,
            [
                "api",
                "v1",
                "admin",
                "environments",
                _,
                "principal-authority",
            ],
        ) => handle_principal_authority(&guard, request),

        // --- Files ---
        (Method::Post, ["api", "v1", "files", "organisations", org_id, "files"]) => {
            handle_file_upload(&mut guard, org_id, &query, request)
        }
        (
            Method::Put,
            [
                "api",
                "v1",
                "files",
                "organisations",
                org_id,
                "files",
                file_id,
                "content",
            ],
        ) => handle_file_replace(&mut guard, org_id, file_id, &query, request),
        (Method::Get, ["api", "v1", "files", "organisations", org_id, "files"]) => {
            handle_file_list(&guard, org_id, &query)
        }
        (
            Method::Post,
            [
                "api",
                "v1",
                "files",
                "organisations",
                org_id,
                "files",
                "lookup-idempotency",
            ],
        ) => handle_file_lookup_idempotency(&guard, org_id, request),
        (
            Method::Get,
            [
                "api",
                "v1",
                "files",
                "organisations",
                org_id,
                "files",
                file_id,
            ],
        ) => handle_file_get(&guard, org_id, file_id),
        (
            Method::Delete,
            [
                "api",
                "v1",
                "files",
                "organisations",
                org_id,
                "files",
                file_id,
            ],
        ) => handle_file_delete(&mut guard, org_id, file_id),
        (
            Method::Post,
            [
                "api",
                "v1",
                "files",
                "organisations",
                org_id,
                "files",
                file_id,
                "grants",
            ],
        ) => handle_file_grant(&mut guard, org_id, file_id, request),
        (Method::Get, ["api", "v1", "files", "downloads", grant_token]) => {
            handle_file_download(&guard, grant_token)
        }
        (Method::Get, ["api", "v1", "files", "organisations", org_id, "usage"]) => {
            handle_file_usage(&guard, org_id)
        }
        (Method::Put, ["api", "v1", "files", "organisations", org_id, "quota"]) => {
            handle_file_quota(&mut guard, org_id, request)
        }
        (Method::Get, ["api", "v1", "files", "organisations", org_id, "export"]) => {
            handle_file_export(&guard, org_id)
        }

        // --- Notifications ---
        (Method::Post, ["v1", "notifications", "environments", env_id, "send"]) => {
            handle_notification_send(&mut guard, env_id, request)
        }
        (Method::Post, ["v1", "notifications", "environments", env_id, "cancel"]) => {
            handle_notification_cancel(&mut guard, env_id, request)
        }
        (
            Method::Get,
            [
                "v1",
                "notifications",
                "environments",
                env_id,
                "deliveries",
                source_key,
            ],
        ) => handle_notification_status(&guard, env_id, source_key),
        (
            Method::Get,
            [
                "v1",
                "notifications",
                "environments",
                env_id,
                "captured-messages",
            ],
        ) => handle_captured_messages_list(&guard, env_id),
        (
            Method::Delete,
            [
                "v1",
                "notifications",
                "environments",
                env_id,
                "captured-messages",
            ],
        ) => handle_captured_messages_clear(&mut guard, env_id),
        (
            Method::Get,
            [
                "v1",
                "notifications",
                "environments",
                env_id,
                "captured-messages",
                message_id,
            ],
        ) => handle_captured_message_get(&guard, env_id, message_id),
        (Method::Post, ["v1", "notifications", "environments", env_id, "templates"]) => {
            handle_notification_create_template(&mut guard, env_id, request)
        }
        (Method::Get, ["v1", "notifications", "environments", env_id, "templates"]) => {
            let templates = guard
                .notification_templates
                .get(*env_id)
                .cloned()
                .unwrap_or_default();
            json_response(200, &AppNotificationTemplateList { templates })
        }
        (
            Method::Get,
            [
                "v1",
                "notifications",
                "environments",
                env_id,
                "templates",
                template_key,
            ],
        ) => handle_notification_get_template(&guard, env_id, template_key, query.get("version")),
        (
            Method::Get,
            [
                "v1",
                "notifications",
                "environments",
                env_id,
                "templates",
                template_key,
                "versions",
                version,
            ],
        ) => handle_notification_get_template(
            &guard,
            env_id,
            template_key,
            Some(&(*version).to_owned()),
        ),
        (Method::Post, ["v1", "notifications", "environments", env_id, "preview"]) => {
            handle_notification_preview(&guard, env_id, None, request)
        }
        (
            Method::Post,
            [
                "v1",
                "notifications",
                "environments",
                env_id,
                "templates",
                template_key,
                "preview",
            ],
        ) => handle_notification_preview(&guard, env_id, Some(template_key), request),

        // --- Realtime ---
        (Method::Post, ["api", "v1", "realtime", "environments", env_id, "changes"]) => {
            handle_realtime_publish(&mut guard, env_id, request)
        }
        (Method::Post, ["api", "v1", "realtime", "environments", env_id, "grants"]) => {
            handle_realtime_grant(&mut guard, env_id, request)
        }
        (Method::Get, ["api", "v1", "realtime", "environments", env_id, "status"]) => {
            handle_realtime_status(&guard, env_id)
        }

        // --- Processing ---
        (Method::Get, ["api", "v1", "processing", "environments", env_id, "status"]) => {
            json_response(
                200,
                &AppProcessingStatus {
                    environment_id: (*env_id).to_owned(),
                    status: "ready".to_owned(),
                    worker_count: 1,
                },
            )
        }

        // --- Audit & Usage ---
        (Method::Post, ["api", "v1", "admin", "apps", slug, "audit-events"])
        | (Method::Post, ["api", "v1", "admin", "environments", slug, "audit-events"]) => {
            handle_audit_record(&mut guard, slug, request)
        }
        (Method::Get, ["api", "v1", "admin", "audit", "events"]) => handle_audit_list(&guard),
        (Method::Post, ["api", "v1", "admin", "apps", slug, "usage"])
        | (Method::Post, ["api", "v1", "admin", "environments", slug, "usage"]) => {
            handle_usage_record(&mut guard, slug, request)
        }
        (Method::Get, ["api", "v1", "admin", "usage"])
        | (Method::Get, ["api", "v1", "admin", "usage", "me"]) => {
            handle_usage_list(&guard, query.get("meter").map(String::as_str))
        }

        _ => {
            let audit_snapshot = guard.audit_events.clone();
            if let Some(res) = guard.steps_2_to_6.dispatch(
                request.method,
                segments.as_slice(),
                &query,
                request,
                &audit_snapshot,
            ) {
                res
            } else {
                Err(TransportError::UnsupportedFakeRoute {
                    method: request.method.as_str().to_owned(),
                    path,
                })
            }
        }
    }
}

/// Mirrors real Custd: these routes refuse an app user's own token and accept only a server
/// credential.
fn refuses_application_user(path: &str, authorization: &str) -> bool {
    let server_only = [
        "/api/v1/admin/",
        "/v1/notifications/",
        "/api/v1/processing/",
    ]
    .iter()
    .any(|prefix| path.starts_with(prefix));
    let mut parts = authorization.split('.');
    let (Some(_), Some(payload), Some(_), None) =
        (parts.next(), parts.next(), parts.next(), parts.next())
    else {
        return false;
    };
    server_only
        && URL_SAFE_NO_PAD
            .decode(payload)
            .ok()
            .and_then(|bytes| serde_json::from_slice::<Value>(&bytes).ok())
            .is_some_and(|claims| claims["ext"]["principal_kind"] == "application")
}

fn handle_authority_check(
    state: &FakeState,
    request: &HttpRequest,
) -> std::result::Result<HttpResponse, TransportError> {
    let body: ApplicationAuthorityRequest = parse_body(request)?;
    let decision = if let Some(reason) = state.withdrawn_tokens.get(&body.access_token) {
        ApplicationAuthorityDecision {
            authorized: false,
            reason: reason.clone(),
        }
    } else {
        ApplicationAuthorityDecision {
            authorized: true,
            reason: "authorized".to_owned(),
        }
    };
    json_response(200, &decision)
}

fn handle_principal_authority(
    state: &FakeState,
    request: &HttpRequest,
) -> std::result::Result<HttpResponse, TransportError> {
    let body: AppPrincipalAuthorityRequest = parse_body(request)?;
    let (authorized, reason) = state
        .principal_authority
        .get(&(body.organisation_id, body.principal_id))
        .cloned()
        .unwrap_or((false, "principal_not_found".to_owned()));
    json_response(200, &AppPrincipalAuthorityDecision { authorized, reason })
}

fn handle_file_upload(
    state: &mut FakeState,
    org_id: &str,
    query: &HashMap<String, String>,
    request: &HttpRequest,
) -> std::result::Result<HttpResponse, TransportError> {
    let idempotency_key = request_header(request, "idempotency-key").map(str::to_owned);
    if let Some(key) = &idempotency_key
        && let Some(existing) = state.files.get(org_id).and_then(|list| {
            list.iter()
                .find(|f| f.idempotency_key.as_deref() == Some(key))
        })
    {
        return json_response(200, &existing.record);
    }

    let bytes = request.body.clone().unwrap_or_default();
    let sha256_hex = encode_hex(digest(&SHA256, &bytes).as_ref());
    let file_id = state.next_id("file");
    let version_id = state.next_id("ver");
    let content_type = query
        .get("declaredContentType")
        .cloned()
        .unwrap_or_else(|| "application/octet-stream".to_owned());
    let record = AppFileRecord {
        file_id,
        current_version_id: version_id,
        profile: query
            .get("profile")
            .cloned()
            .unwrap_or_else(|| "document".to_owned()),
        created_by_subject: "client:fake-app-server".to_owned(),
        created_at: state.clock().iso(),
        updated_at: state.clock().iso(),
        company_id: "01950000-0000-7000-8000-000000000010".to_owned(),
        project_id: "01950000-0000-7000-8000-000000000020".to_owned(),
        environment_id: state.config.environment_id.clone(),
        organisation_id: org_id.to_owned(),
        original_filename: query
            .get("filename")
            .cloned()
            .unwrap_or_else(|| "upload.bin".to_owned()),
        byte_size: bytes.len() as i64,
        sha256_hex,
        declared_content_type: content_type.clone(),
        detected_content_type: content_type,
    };
    state
        .files
        .entry(org_id.to_owned())
        .or_default()
        .push(FakeStoredFile {
            record: record.clone(),
            bytes,
            idempotency_key,
        });
    json_response(201, &record)
}

fn handle_file_replace(
    state: &mut FakeState,
    org_id: &str,
    file_id: &str,
    query: &HashMap<String, String>,
    request: &HttpRequest,
) -> std::result::Result<HttpResponse, TransportError> {
    let new_version = state.next_id("ver");
    let bytes = request.body.clone().unwrap_or_default();
    let sha256_hex = encode_hex(digest(&SHA256, &bytes).as_ref());
    let Some(entry) = state
        .files
        .get_mut(org_id)
        .and_then(|list| list.iter_mut().find(|f| f.record.file_id == file_id))
    else {
        return problem_response(404, "file_not_found", "file not found");
    };
    entry.bytes = bytes;
    entry.record.current_version_id = new_version;
    entry.record.byte_size = entry.bytes.len() as i64;
    entry.record.sha256_hex = sha256_hex;
    if let Some(name) = query.get("filename") {
        entry.record.original_filename = name.clone();
    }
    if let Some(ct) = query.get("declaredContentType") {
        entry.record.declared_content_type = ct.clone();
        entry.record.detected_content_type = ct.clone();
    }
    let record = entry.record.clone();
    json_response(200, &record)
}

fn handle_file_list(
    state: &FakeState,
    org_id: &str,
    query: &HashMap<String, String>,
) -> std::result::Result<HttpResponse, TransportError> {
    let profile = query.get("profile").map(String::as_str);
    let offset: usize = query
        .get("offset")
        .and_then(|v| v.parse().ok())
        .unwrap_or(0);
    let limit: usize = query
        .get("limit")
        .and_then(|v| v.parse().ok())
        .unwrap_or(usize::MAX);
    let matched: Vec<AppFileRecord> = state
        .files
        .get(org_id)
        .into_iter()
        .flatten()
        .filter(|f| profile.is_none_or(|p| f.record.profile == p))
        .map(|f| f.record.clone())
        .collect();
    let total = matched.len() as i64;
    let files = matched.into_iter().skip(offset).take(limit).collect();
    json_response(200, &AppFileList { files, total })
}

fn handle_file_lookup_idempotency(
    state: &FakeState,
    org_id: &str,
    request: &HttpRequest,
) -> std::result::Result<HttpResponse, TransportError> {
    let body: LookupIdempotencyKeysRequest = parse_body(request)?;
    let mut matches = Vec::new();
    if let Some(list) = state.files.get(org_id) {
        for key in body.keys {
            if let Some(found) = list
                .iter()
                .find(|f| f.idempotency_key.as_deref() == Some(key.as_str()))
            {
                matches.push(AppFileIdempotencyMatch {
                    idempotency_key: key,
                    file: found.record.clone(),
                });
            }
        }
    }
    json_response(200, &AppFileIdempotencyLookupResponse { matches })
}

fn handle_file_get(
    state: &FakeState,
    org_id: &str,
    file_id: &str,
) -> std::result::Result<HttpResponse, TransportError> {
    let Some(entry) = state
        .files
        .get(org_id)
        .and_then(|list| list.iter().find(|f| f.record.file_id == file_id))
    else {
        return problem_response(404, "file_not_found", "file not found");
    };
    json_response(200, &entry.record)
}

fn handle_file_delete(
    state: &mut FakeState,
    org_id: &str,
    file_id: &str,
) -> std::result::Result<HttpResponse, TransportError> {
    let Some(list) = state.files.get_mut(org_id) else {
        return problem_response(404, "file_not_found", "file not found");
    };
    let before = list.len();
    list.retain(|f| f.record.file_id != file_id);
    if list.len() == before {
        return problem_response(404, "file_not_found", "file not found");
    }
    Ok(HttpResponse {
        status: 204,
        headers: Vec::new(),
        body: Vec::new(),
    })
}

fn handle_file_grant(
    state: &mut FakeState,
    org_id: &str,
    file_id: &str,
    request: &HttpRequest,
) -> std::result::Result<HttpResponse, TransportError> {
    let body: AppFileGrantRequest = parse_body(request)?;
    let exists = state
        .files
        .get(org_id)
        .is_some_and(|list| list.iter().any(|f| f.record.file_id == file_id));
    if !exists {
        return problem_response(404, "file_not_found", "file not found");
    }
    let grant_token = state.next_id("grant");
    state.file_grants.insert(
        grant_token.clone(),
        FakeGrantEntry {
            org_id: org_id.to_owned(),
            file_id: file_id.to_owned(),
            disposition: body.disposition.clone(),
        },
    );
    json_response(
        201,
        &AppFileGrant {
            download_url: format!("/api/v1/files/downloads/{grant_token}"),
            grant_token,
            disposition: body.disposition,
            expires_at: state
                .clock()
                .iso_in(grant_ttl(body.ttl_seconds.unsigned_abs())),
        },
    )
}

fn grant_ttl(seconds: u64) -> Duration {
    Duration::from_secs(if seconds == 0 { 300 } else { seconds })
}

/// The header as Custd's files API writes it (RFC 6266): plain, quoted, or percent-encoded UTF-8.
fn content_disposition(disposition: &str, filename: &str) -> String {
    let safe = |byte: u8| byte.is_ascii_alphanumeric() || b"!#$&+-.^_`{|}~".contains(&byte);
    if filename
        .bytes()
        .any(|byte| byte != b'\t' && !(b' '..=b'~').contains(&byte))
    {
        let encoded: String = filename
            .bytes()
            .map(|byte| {
                if safe(byte) {
                    char::from(byte).to_string()
                } else {
                    format!("%{byte:02X}")
                }
            })
            .collect();
        return format!("{disposition}; filename*=utf-8''{encoded}");
    }
    let token = |byte: u8| safe(byte) || b"%'*".contains(&byte);
    if !filename.is_empty() && filename.bytes().all(token) {
        return format!("{disposition}; filename={filename}");
    }
    let quoted = filename.replace('\\', "\\\\").replace('"', "\\\"");
    format!("{disposition}; filename=\"{quoted}\"")
}

fn handle_file_download(
    state: &FakeState,
    grant_token: &str,
) -> std::result::Result<HttpResponse, TransportError> {
    let Some(grant) = state.file_grants.get(grant_token) else {
        return problem_response(404, "grant_not_found", "download grant not found");
    };
    let Some(file) = state
        .files
        .get(&grant.org_id)
        .and_then(|list| list.iter().find(|f| f.record.file_id == grant.file_id))
    else {
        return problem_response(404, "file_not_found", "file not found");
    };
    Ok(HttpResponse {
        status: 200,
        headers: vec![
            (
                "content-type".to_owned(),
                file.record.detected_content_type.clone(),
            ),
            (
                "content-disposition".to_owned(),
                content_disposition(&grant.disposition, &file.record.original_filename),
            ),
        ],
        body: file.bytes.clone(),
    })
}

fn compute_file_usage(state: &FakeState, org_id: &str) -> AppFileUsage {
    let files = state.files.get(org_id);
    let used_bytes: i64 = files
        .into_iter()
        .flatten()
        .map(|f| f.record.byte_size)
        .sum();
    let file_count = files.map_or(0, Vec::len) as i64;
    let (max_bytes, max_files) = state
        .file_quotas
        .get(org_id)
        .copied()
        .unwrap_or((1_073_741_824, 10_000));
    AppFileUsage {
        company_id: "01950000-0000-7000-8000-000000000010".to_owned(),
        environment_id: state.config.environment_id.clone(),
        organisation_id: org_id.to_owned(),
        used_bytes,
        file_count,
        max_bytes,
        max_files,
        package_max_bytes: 10_737_418_240,
        package_max_files: 100_000,
    }
}

fn handle_file_usage(
    state: &FakeState,
    org_id: &str,
) -> std::result::Result<HttpResponse, TransportError> {
    json_response(200, &compute_file_usage(state, org_id))
}

fn handle_file_quota(
    state: &mut FakeState,
    org_id: &str,
    request: &HttpRequest,
) -> std::result::Result<HttpResponse, TransportError> {
    let body: AppFileQuotaRequest = parse_body(request)?;
    state
        .file_quotas
        .insert(org_id.to_owned(), (body.max_bytes, body.max_files));
    json_response(200, &compute_file_usage(state, org_id))
}

fn handle_file_export(
    state: &FakeState,
    org_id: &str,
) -> std::result::Result<HttpResponse, TransportError> {
    let mut archive = Vec::new();
    if let Some(files) = state.files.get(org_id) {
        for file in files {
            archive.extend_from_slice(&file.bytes);
        }
    }
    Ok(HttpResponse {
        status: 200,
        headers: vec![("content-type".to_owned(), "application/gzip".to_owned())],
        body: archive,
    })
}

fn handle_notification_send(
    state: &mut FakeState,
    slug: &str,
    request: &HttpRequest,
) -> std::result::Result<HttpResponse, TransportError> {
    let body: AppNotificationSendRequest = parse_body(request)?;
    if let Some(existing) = state
        .notifications
        .iter()
        .find(|n| n.app_slug == slug && n.request.source_key == body.source_key)
    {
        return json_response(200, &existing.result);
    }
    let channel = if body.recipient_phone.is_some() && body.recipient_email.is_none() {
        "sms"
    } else {
        "email"
    };
    let result = AppNotificationSendResult {
        message_uuid: state.next_id("msg"),
        delivery_uuid: state.next_id("dlv"),
        source_key: body.source_key.clone(),
        channel: channel.to_owned(),
        template_key: body.template_key.clone(),
        template_version: body.version.unwrap_or(1),
        state: if body.scheduled_at.is_some() {
            "scheduled".to_owned()
        } else {
            "queued".to_owned()
        },
        scheduled_at: body.scheduled_at.clone(),
    };
    state.notifications.push(FakeSentNotification {
        app_slug: slug.to_owned(),
        request: body,
        result: result.clone(),
        cancelled: false,
        created_at: state.clock().iso(),
        expires_at: state.clock().iso_in(Duration::from_secs(86_400)),
        cancelled_at: None,
    });
    json_response(202, &result)
}

fn handle_notification_cancel(
    state: &mut FakeState,
    slug: &str,
    request: &HttpRequest,
) -> std::result::Result<HttpResponse, TransportError> {
    let body: AppNotificationCancelRequest = parse_body(request)?;
    let now = state.clock().iso();
    let Some(entry) = state
        .notifications
        .iter_mut()
        .find(|n| n.app_slug == slug && n.request.source_key == body.source_key)
    else {
        return problem_response(404, "notification_not_found", "notification not found");
    };
    entry.cancelled = true;
    entry.cancelled_at = Some(now.clone());
    entry.result.state = "cancelled".to_owned();
    json_response(
        200,
        &AppNotificationCancelResult {
            message_uuid: entry.result.message_uuid.clone(),
            delivery_uuid: entry.result.delivery_uuid.clone(),
            source_key: entry.result.source_key.clone(),
            state: "cancelled".to_owned(),
            cancelled_at: now,
        },
    )
}

fn handle_notification_status(
    state: &FakeState,
    slug: &str,
    source_key: &str,
) -> std::result::Result<HttpResponse, TransportError> {
    let Some(entry) = state
        .notifications
        .iter()
        .find(|n| n.app_slug == slug && n.request.source_key == source_key)
    else {
        return problem_response(404, "notification_not_found", "notification not found");
    };
    json_response(
        200,
        &AppNotificationDeliveryStatus {
            message_uuid: entry.result.message_uuid.clone(),
            delivery_uuid: entry.result.delivery_uuid.clone(),
            source_key: entry.result.source_key.clone(),
            environment_id: slug.to_owned(),
            channel: entry.result.channel.clone(),
            state: entry.result.state.clone(),
            attempt_count: if entry.cancelled { 0 } else { 1 },
            created_at: entry.created_at.clone(),
            updated_at: entry
                .cancelled_at
                .as_ref()
                .unwrap_or(&entry.created_at)
                .clone(),
            cancelled_at: entry.cancelled_at.clone(),
            scheduled_at: entry.result.scheduled_at.clone(),
            ..AppNotificationDeliveryStatus::default()
        },
    )
}

fn to_captured_message(entry: &FakeSentNotification) -> CapturedMessage {
    let recipient = entry
        .request
        .recipient_email
        .clone()
        .or_else(|| entry.request.recipient_phone.clone())
        .unwrap_or_default();
    CapturedMessage {
        id: entry.result.message_uuid.clone(),
        environment_id: entry.app_slug.clone(),
        channel: entry.result.channel.clone(),
        recipient,
        template_key: Some(entry.result.template_key.clone()),
        source_key: Some(entry.result.source_key.clone()),
        created_at: entry.created_at.clone(),
        expires_at: entry.expires_at.clone(),
        ..CapturedMessage::default()
    }
}

fn handle_captured_messages_list(
    state: &FakeState,
    env_id: &str,
) -> std::result::Result<HttpResponse, TransportError> {
    let messages = state
        .notifications
        .iter()
        .filter(|n| n.app_slug == env_id)
        .map(to_captured_message)
        .collect();
    json_response(200, &ListCapturedMessagesResponse { messages })
}

fn handle_captured_message_get(
    state: &FakeState,
    env_id: &str,
    message_id: &str,
) -> std::result::Result<HttpResponse, TransportError> {
    let Some(entry) = state
        .notifications
        .iter()
        .find(|n| n.app_slug == env_id && n.result.message_uuid == message_id)
    else {
        return problem_response(
            404,
            "captured_message_not_found",
            "captured message not found",
        );
    };
    json_response(200, &to_captured_message(entry))
}

fn handle_captured_messages_clear(
    state: &mut FakeState,
    env_id: &str,
) -> std::result::Result<HttpResponse, TransportError> {
    let before = state.notifications.len();
    state.notifications.retain(|n| n.app_slug != env_id);
    let deleted_count = (before - state.notifications.len()) as i64;
    json_response(200, &ClearCapturedMessagesResult { deleted_count })
}

fn handle_notification_create_template(
    state: &mut FakeState,
    slug: &str,
    request: &HttpRequest,
) -> std::result::Result<HttpResponse, TransportError> {
    let body: CreateAppNotificationTemplateRequest = parse_body(request)?;
    let next_version = state.notification_templates.get(slug).map_or(1, |list| {
        list.iter()
            .filter(|t| t.template_key == body.template_key)
            .map(|t| t.version)
            .max()
            .unwrap_or(0)
            + 1
    });
    let digest_hex = encode_hex(digest(&SHA256, body.body_template.as_bytes()).as_ref());
    let tpl = AppNotificationTemplate {
        template_key: body.template_key,
        version: next_version,
        channel: body.channel,
        body_template: body.body_template,
        declared_variables: body.declared_variables,
        id: state.next_id("tpl"),
        project_id: "01950000-0000-7000-8000-000000000020".to_owned(),
        environment_id: slug.to_owned(),
        digest_sha256: digest_hex,
        created_at: state.clock().iso(),
        html_template: body.html_template,
        subject_template: body.subject_template,
    };
    state
        .notification_templates
        .entry(slug.to_owned())
        .or_default()
        .push(tpl.clone());
    json_response(201, &tpl)
}

fn handle_notification_get_template(
    state: &FakeState,
    slug: &str,
    template_key: &str,
    version: Option<&String>,
) -> std::result::Result<HttpResponse, TransportError> {
    let requested_version: Option<i64> = version.and_then(|v| v.parse().ok());
    let found = state.notification_templates.get(slug).and_then(|list| {
        list.iter()
            .filter(|t| t.template_key == template_key)
            .filter(|t| requested_version.is_none_or(|v| t.version == v))
            .max_by_key(|t| t.version)
    });
    let Some(tpl) = found else {
        return problem_response(404, "template_not_found", "template not found");
    };
    json_response(200, tpl)
}

fn handle_notification_preview(
    state: &FakeState,
    slug: &str,
    path_key: Option<&str>,
    request: &HttpRequest,
) -> std::result::Result<HttpResponse, TransportError> {
    let body: AppNotificationTemplatePreviewRequest = parse_body(request)?;
    let key = path_key
        .map(str::to_owned)
        .or(body.template_key)
        .unwrap_or_default();
    let tpl = state.notification_templates.get(slug).and_then(|list| {
        list.iter()
            .filter(|t| t.template_key == key)
            .filter(|t| body.version.is_none_or(|v| t.version == v))
            .max_by_key(|t| t.version)
    });
    let (channel, mut text, html, subject) = match tpl {
        Some(t) => (
            t.channel.clone(),
            t.body_template.clone(),
            t.html_template.clone(),
            t.subject_template.clone(),
        ),
        None => ("email".to_owned(), String::new(), None, None),
    };
    if let Some(vars) = &body.variables {
        for (name, value) in vars {
            let rendered = match value {
                Value::String(s) => s.clone(),
                other => other.to_string(),
            };
            text = text.replace(&format!("{{{{{name}}}}}"), &rendered);
        }
    }
    json_response(
        200,
        &RenderedAppNotificationTemplate {
            channel,
            text,
            html,
            subject,
        },
    )
}

fn handle_realtime_publish(
    state: &mut FakeState,
    slug: &str,
    request: &HttpRequest,
) -> std::result::Result<HttpResponse, TransportError> {
    let batch: AppRealtimePublishBatch = parse_body(request)?;
    let accepted = batch.changes.len() as i64;
    let now = state.clock().iso();
    for change in batch.changes {
        state.realtime_changes.push(FakePublishedRealtimeChange {
            app_slug: slug.to_owned(),
            change,
            published_at: now.clone(),
        });
    }
    json_response(202, &AppRealtimePublishResult { accepted })
}

fn handle_realtime_grant(
    state: &mut FakeState,
    _slug: &str,
    request: &HttpRequest,
) -> std::result::Result<HttpResponse, TransportError> {
    let body: AppRealtimeGrantRequest = parse_body(request)?;
    let token = state.next_id("rt-grant");
    json_response(
        200,
        &AppRealtimeGrant {
            token,
            expires_at: state.clock().iso_in(grant_ttl(body.ttl_seconds.into())),
        },
    )
}

fn handle_realtime_status(
    state: &FakeState,
    slug: &str,
) -> std::result::Result<HttpResponse, TransportError> {
    let published: Vec<_> = state
        .realtime_changes
        .iter()
        .filter(|c| c.app_slug == slug)
        .collect();
    let count = published.len() as i64;
    let status = AppRealtimeStatus {
        state: if count > 0 {
            AppRealtimeState::Live
        } else {
            AppRealtimeState::Idle
        },
        last_published_at: published.last().map(|c| c.published_at.clone()),
        accepted: AppRealtimeWindowCounts {
            last_hour: count,
            last_24_hours: count,
        },
        rate_limited: AppRealtimeWindowCounts {
            last_hour: 0,
            last_24_hours: 0,
        },
        refused: AppRealtimeWindowCounts {
            last_hour: 0,
            last_24_hours: 0,
        },
        connections: 0,
        subscriptions: 0,
        limits: AppRealtimeLimits {
            changes_per_batch: 100,
            publish_rate_per_app: 60,
            publish_burst_per_app: 120,
            publish_rate_per_tenant: 300,
            grant_rate_per_app: 60,
            channels_per_grant: 16,
            min_grant_ttl_seconds: 60,
            max_grant_ttl_seconds: 900,
            max_channel_subscriptions: 1000,
        },
    };
    json_response(200, &status)
}

fn handle_audit_record(
    state: &mut FakeState,
    slug: &str,
    request: &HttpRequest,
) -> std::result::Result<HttpResponse, TransportError> {
    let batch: AppAuditEventBatch = parse_body(request)?;
    let mut recorded = 0i64;
    let mut duplicates = 0i64;
    for event in batch.events {
        let already = state
            .audit_events
            .iter()
            .any(|e| e.app_slug == slug && e.event.event_id == event.event_id);
        if already {
            duplicates += 1;
        } else {
            state.audit_events.push(FakeRecordedAuditEvent {
                app_slug: slug.to_owned(),
                event,
            });
            recorded += 1;
        }
    }
    json_response(
        200,
        &AppWriteResult {
            recorded,
            duplicates,
        },
    )
}

fn handle_audit_list(state: &FakeState) -> std::result::Result<HttpResponse, TransportError> {
    let events = state
        .audit_events
        .iter()
        .map(|entry| AuditEvent {
            event_id: entry.event.event_id.clone(),
            tenant_slug: "fake-tenant".to_owned(),
            actor_kind: "app".to_owned(),
            action: format!("app.{}", entry.event.action),
            resource_type: format!("app.{}", entry.event.resource_type),
            created_at: entry.event.occurred_at.clone(),
            outcome: match entry.event.outcome {
                AppAuditOutcome::Success => AuditEventOutcome::Success,
                AppAuditOutcome::Failure => AuditEventOutcome::Failure,
                AppAuditOutcome::Denied => AuditEventOutcome::Denied,
            },
            actor_display_name: entry.app_slug.clone(),
            actor_reference: None,
            actor_roles: Vec::new(),
            changes: Vec::new(),
            correlation_id: None,
            details: BTreeMap::new(),
            domain_history: None,
            method: None,
            network: None,
            operation_id: None,
            path: None,
            permission: None,
            resource_id: entry.event.resource_id.clone(),
            service: Some("admin-api".to_owned()),
        })
        .collect();
    json_response(
        200,
        &AuditListResponse {
            events,
            next_cursor: AuditListCursor { cursor: None },
            coverage_begins_at: None,
            retention: None,
        },
    )
}

fn handle_usage_record(
    state: &mut FakeState,
    slug: &str,
    request: &HttpRequest,
) -> std::result::Result<HttpResponse, TransportError> {
    let batch: AppUsageBatch = parse_body(request)?;
    let mut recorded = 0i64;
    let mut duplicates = 0i64;
    for fact in batch.facts {
        let already = state
            .usage_facts
            .iter()
            .any(|f| f.app_slug == slug && f.fact.sequence == fact.sequence);
        if already {
            duplicates += 1;
        } else {
            state.usage_facts.push(FakeRecordedUsageFact {
                app_slug: slug.to_owned(),
                fact,
            });
            recorded += 1;
        }
    }
    json_response(
        200,
        &AppWriteResult {
            recorded,
            duplicates,
        },
    )
}

fn handle_usage_list(
    state: &FakeState,
    meter_filter: Option<&str>,
) -> std::result::Result<HttpResponse, TransportError> {
    let mut totals_map: BTreeMap<(String, String), i64> = BTreeMap::new();
    let mut rows = Vec::new();
    for entry in &state.usage_facts {
        let meter_slug = format!("app.{}.{}", entry.app_slug, entry.fact.meter);
        if meter_filter.is_some_and(|m| m != meter_slug && m != entry.fact.meter) {
            continue;
        }
        *totals_map
            .entry((meter_slug.clone(), entry.fact.unit.clone()))
            .or_insert(0) += entry.fact.quantity;
        rows.push(UsageRow {
            account_company_slug: "fake-tenant".to_owned(),
            data_space_company_slug: "fake-tenant".to_owned(),
            meter_slug,
            meter_version: 1,
            unit: entry.fact.unit.clone(),
            window_start: entry.fact.occurred_at.clone(),
            window_end: entry.fact.occurred_at.clone(),
            quantity: entry.fact.quantity,
            source_watermark: entry.fact.sequence,
            completeness_state: "complete".to_owned(),
            correction_generation: 1,
            calculation_version: 1,
        });
    }
    let totals = totals_map
        .into_iter()
        .map(|((meter_slug, unit), quantity)| UsageTotal {
            account_company_slug: "fake-tenant".to_owned(),
            data_space_company_slug: "fake-tenant".to_owned(),
            meter_slug,
            unit,
            quantity,
        })
        .collect();
    json_response(
        200,
        &UsageResponse {
            schema_version: "1.0.0".to_owned(),
            start: "2026-12-01T00:00:00Z".to_owned(),
            end: "2026-12-31T23:59:59Z".to_owned(),
            rows,
            totals,
            source_watermark: state.usage_facts.len() as i64,
            contains_provisional: false,
            contains_incomplete: false,
            company_slug: Some("fake-tenant".to_owned()),
        },
    )
}

fn request_header<'a>(request: &'a HttpRequest, name: &str) -> Option<&'a str> {
    request
        .headers
        .iter()
        .find(|(k, _)| k.eq_ignore_ascii_case(name))
        .map(|(_, v)| v.as_str())
}

fn parse_body<T: serde::de::DeserializeOwned>(
    request: &HttpRequest,
) -> std::result::Result<T, TransportError> {
    let bytes = request.body.as_deref().unwrap_or(b"null");
    serde_json::from_slice(bytes)
        .map_err(|err| TransportError::Failed(format!("fake decode request body: {err}")))
}

fn json_response<T: Serialize>(
    status: u16,
    value: &T,
) -> std::result::Result<HttpResponse, TransportError> {
    let body = serde_json::to_vec(value)
        .map_err(|err| TransportError::Failed(format!("fake encode response: {err}")))?;
    Ok(HttpResponse {
        status,
        headers: vec![("content-type".to_owned(), "application/json".to_owned())],
        body,
    })
}

fn problem_response(
    status: u16,
    code: &str,
    detail: &str,
) -> std::result::Result<HttpResponse, TransportError> {
    json_response(
        status,
        &json!({
            "type": format!("https://custd.com/problems/{code}"),
            "title": detail,
            "status": status,
            "detail": detail,
            "code": code,
        }),
    )
}

fn parse_der_rsa_public_key(der: &[u8]) -> Option<(&[u8], &[u8])> {
    let (seq, rest) = read_der_tlv(der, 0x30)?;
    if !rest.is_empty() {
        return None;
    }
    let (n, rest) = read_der_tlv(seq, 0x02)?;
    let (e, rest) = read_der_tlv(rest, 0x02)?;
    if !rest.is_empty() {
        return None;
    }
    Some((strip_leading_zero(n), strip_leading_zero(e)))
}

fn read_der_tlv(input: &[u8], expected_tag: u8) -> Option<(&[u8], &[u8])> {
    if *input.first()? != expected_tag {
        return None;
    }
    let first_len = *input.get(1)?;
    let (len, header_len) = if first_len & 0x80 == 0 {
        (usize::from(first_len), 2)
    } else {
        let num_bytes = usize::from(first_len & 0x7f);
        if num_bytes == 0 || num_bytes > 4 || input.len() < 2 + num_bytes {
            return None;
        }
        let mut len = 0usize;
        for &b in &input[2..2 + num_bytes] {
            len = (len << 8) | usize::from(b);
        }
        (len, 2 + num_bytes)
    };
    let end = header_len.checked_add(len)?;
    if end > input.len() {
        return None;
    }
    Some((&input[header_len..end], &input[end..]))
}

fn strip_leading_zero(bytes: &[u8]) -> &[u8] {
    match bytes.strip_prefix(&[0]) {
        Some(trimmed) if !trimmed.is_empty() => trimmed,
        _ => bytes,
    }
}

fn percent_decode_segment(input: &str) -> String {
    let bytes = input.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i] == b'%'
            && i + 2 < bytes.len()
            && let (Some(hi), Some(lo)) = (hex_nibble(bytes[i + 1]), hex_nibble(bytes[i + 2]))
        {
            out.push((hi << 4) | lo);
            i += 3;
            continue;
        }
        out.push(bytes[i]);
        i += 1;
    }
    String::from_utf8_lossy(&out).into_owned()
}

fn hex_nibble(byte: u8) -> Option<u8> {
    match byte {
        b'0'..=b'9' => Some(byte - b'0'),
        b'a'..=b'f' => Some(byte - b'a' + 10),
        b'A'..=b'F' => Some(byte - b'A' + 10),
        _ => None,
    }
}

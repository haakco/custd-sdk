use std::fmt;

use serde_json::{Value, json};
use url::Url;

use crate::client::ENV_CUSTD_API_URL;
use crate::site_collector::{DEFAULT_ENVIRONMENT, is_key_char};
use crate::transport::is_secure_or_local_http;

use super::otlp::attributes;

/// The Site's trace key, `site_tk_`. It is a server secret: never put it in a browser or a mobile app.
pub const ENV_CUSTD_TRACE_KEY: &str = "CUSTD_TRACE_KEY";
/// The part of all requests that is sent, 0 to 1.
pub const ENV_CUSTD_TRACE_SAMPLE: &str = "CUSTD_TRACE_SAMPLE";
/// Requests that take this long are always sent, and jobs that take 10 times this long.
pub const ENV_CUSTD_TRACE_SLOW_MS: &str = "CUSTD_TRACE_SLOW_MS";

const ENV_CUSTD_ENV: &str = "CUSTD_ENV";
const KEY_PREFIX: &str = "site_tk_";
const KEY_RANDOM_LENGTH: usize = 48;
const DEFAULT_BASE_URL: &str = "https://custd.com";
const DEFAULT_SAMPLE: f64 = 0.01;
const DEFAULT_SLOW_MS: u64 = 500;
const MAX_SLOW_MS_DIGITS: usize = 9;
const INVALID_WARNING: &str =
    "custd: tracing is off, because the trace key or the server URL is not valid";

/// What a [`Tracer`](super::Tracer) sends, and where. Without a valid key and server it sends nothing.
#[derive(Clone)]
pub struct TraceConfig {
    key: String,
    service_name: String,
    pub(super) base_url: String,
    pub(super) environment: Option<String>,
    release: Option<String>,
    commit: Option<String>,
    pub(super) sample: f64,
    pub(super) slow_ms: u64,
}

impl TraceConfig {
    /// Sends to `https://custd.com`: 1 in 100 requests, and all that failed or took 500 ms.
    pub fn new(key: impl Into<String>, service_name: impl Into<String>) -> Self {
        Self {
            key: key.into(),
            service_name: service_name.into(),
            base_url: DEFAULT_BASE_URL.to_owned(),
            environment: None,
            release: None,
            commit: None,
            sample: DEFAULT_SAMPLE,
            slow_ms: DEFAULT_SLOW_MS,
        }
    }

    /// Reads `CUSTD_TRACE_KEY`, `CUSTD_TRACE_SAMPLE`, `CUSTD_TRACE_SLOW_MS`, `CUSTD_API_URL` and, as
    /// [`SiteCollector::from_env`](crate::SiteCollector::from_env) does, `CUSTD_ENV` (default `production`).
    /// Without a key, tracing is off.
    pub fn from_env(service_name: impl Into<String>) -> Self {
        Self::from_env_with(service_name, |name| std::env::var(name).ok())
    }

    pub(super) fn from_env_with(
        service_name: impl Into<String>,
        lookup: impl Fn(&str) -> Option<String>,
    ) -> Self {
        let text = |name: &str| {
            lookup(name)
                .map(|value| value.trim().to_owned())
                .filter(|value| !value.is_empty())
        };
        let config = Self::new(text(ENV_CUSTD_TRACE_KEY).unwrap_or_default(), service_name)
            .with_environment(text(ENV_CUSTD_ENV).unwrap_or_else(|| DEFAULT_ENVIRONMENT.to_owned()))
            .with_sample(sample_from(text(ENV_CUSTD_TRACE_SAMPLE).as_deref()))
            .with_slow_ms(slow_ms_from(text(ENV_CUSTD_TRACE_SLOW_MS).as_deref()));
        match text(ENV_CUSTD_API_URL) {
            Some(base_url) => config.with_base_url(base_url),
            None => config,
        }
    }

    /// The scheme and host of a Custd server. Only a server on this machine may use plain HTTP.
    pub fn with_base_url(mut self, base_url: impl Into<String>) -> Self {
        self.base_url = base_url.into();
        self
    }

    pub fn with_environment(mut self, environment: impl Into<String>) -> Self {
        self.environment = Some(environment.into());
        self
    }

    /// The running release, such as `orders@1.4.0`. A malformed one is left out.
    pub fn with_release(mut self, release: impl Into<String>) -> Self {
        self.release = Some(release.into()).filter(|release| is_release(release));
        self
    }

    /// The Git commit of the running release, 7 to 40 hexadecimal characters. A malformed one is left out.
    pub fn with_commit(mut self, commit: impl Into<String>) -> Self {
        self.commit = Some(commit.into()).filter(|commit| is_commit(commit));
        self
    }

    /// The part of all requests that is sent, 0 to 1.
    pub fn with_sample(mut self, sample: f64) -> Self {
        self.sample = sample;
        self
    }

    /// Requests that take this long are always sent, and jobs that take 10 times this long.
    pub fn with_slow_ms(mut self, slow_ms: u64) -> Self {
        self.slow_ms = slow_ms;
        self
    }

    /// Where traces go. `None` when the key or the server is not valid.
    pub(super) fn url(&self) -> Option<String> {
        let random = self.key.strip_prefix(KEY_PREFIX)?;
        let is_key = random.len() == KEY_RANDOM_LENGTH && random.bytes().all(is_key_char);
        let server = Url::parse(&self.base_url).ok()?;
        let is_origin = server.username().is_empty()
            && server.password().is_none()
            && server.path() == "/"
            && server.query().is_none()
            && server.fragment().is_none();
        (is_key && is_origin && is_secure_or_local_http(&self.base_url))
            .then(|| format!("{}/v1/traces", server.origin().ascii_serialization()))
    }

    /// What to say when tracing was asked for and cannot run. It never shows a part of the key.
    pub(super) fn warning(&self) -> Option<&'static str> {
        (!self.key.is_empty() && self.url().is_none()).then_some(INVALID_WARNING)
    }

    pub(super) fn authorization(&self) -> String {
        format!("Bearer {}", self.key)
    }

    /// The OTLP resource: what every trace of this process says about it.
    pub(super) fn resource(&self) -> Value {
        json!({"attributes": attributes([
            ("service.name", Some(self.service_name.as_str().into())),
            ("service.version", self.release.as_deref().map(Into::into)),
            ("deployment.environment.name", self.environment.as_deref().map(Into::into)),
            ("vcs.ref.head.revision", self.commit.as_deref().map(Into::into)),
            ("telemetry.sdk.name", Some("custd".into())),
        ])})
    }
}

impl fmt::Debug for TraceConfig {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.debug_struct("TraceConfig")
            .field("key", &"<redacted>")
            .field("service_name", &self.service_name)
            .field("base_url", &self.base_url)
            .field("environment", &self.environment)
            .field("release", &self.release)
            .field("commit", &self.commit)
            .field("sample", &self.sample)
            .field("slow_ms", &self.slow_ms)
            .finish()
    }
}

/// The default when the value is not a number from 0 to 1.
pub(super) fn sample_from(value: Option<&str>) -> f64 {
    value
        .and_then(|value| value.trim().parse().ok())
        .filter(|sample| (0.0..=1.0).contains(sample))
        .unwrap_or(DEFAULT_SAMPLE)
}

/// The default when the value is not a whole number above 0.
pub(super) fn slow_ms_from(value: Option<&str>) -> u64 {
    value
        .map(str::trim)
        .filter(|value| value.len() <= MAX_SLOW_MS_DIGITS)
        .filter(|value| !value.starts_with(['0', '+']))
        .and_then(|value| value.parse().ok())
        .unwrap_or(DEFAULT_SLOW_MS)
}

fn is_release(release: &str) -> bool {
    (1..=200).contains(&release.len())
        && release
            .bytes()
            .all(|byte| byte.is_ascii_alphanumeric() || b"@._+-".contains(&byte))
}

fn is_commit(commit: &str) -> bool {
    (7..=40).contains(&commit.len()) && commit.bytes().all(|byte| byte.is_ascii_hexdigit())
}

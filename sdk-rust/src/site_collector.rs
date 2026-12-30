//! A Site's public write key: browser-style event collection (`/api/v1/collect/events`) and
//! error capture (`/api/v1/errors/api/{project}/envelope/`). No bearer token is involved.

use std::fmt;
use std::sync::{Arc, LazyLock, Mutex, PoisonError};
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

use regex::Regex;
use ring::digest;
use ring::rand::{SecureRandom, SystemRandom};
use serde::{Deserialize, Serialize};
use serde_json::json;
use url::Url;

use crate::client::{checked, decode, execute, json_request, trim_base_url};
use crate::error_resend::{ErrorResender, SendAnswer};
use crate::ingest::{check_batch_size, check_receipt, checked_batch};
use crate::transport::{HttpResponse, Method, Transport, TransportError, UreqTransport};
use crate::{
    CollectorBatch, CollectorEvent, Error, EventIngestReceipt, Result, SendEventsResponse, VERSION,
};

const WRITE_KEY_PREFIX: &str = "site_pk_";
const DEFAULT_CUSTD_API_URL: &str = "https://api.custd.com";
pub(crate) const DEFAULT_ENVIRONMENT: &str = "production";
const ERROR_ENVELOPE_PATH: &str = "/api/v1/errors/api/1/envelope/";
const ERROR_CAPTURE_MAX_CAPTURES: f64 = 20.0;
const ERROR_CAPTURE_DEFAULT_REFILL_PER_MINUTE: u32 = 20;
const ERROR_CAPTURE_MAX_CONCURRENT: usize = 4;
const ERROR_CAPTURE_MAX_MESSAGE_LENGTH: usize = 1024;
const ERROR_CAPTURE_TIMEOUT: Duration = Duration::from_secs(2);
const SCRUB_MAX_INPUT_LENGTH: usize = 4096;

type Clock = Arc<dyn Fn() -> Duration + Send + Sync>;

/// Whether the application caught the error.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum ErrorCaptureMode {
    Handled,
    Unhandled,
}

/// One stack frame: a file, a 1-based line and an optional column. Send the file's path in the repository, or its
/// name alone, never an absolute path. Custd can link an error to a function only when the frame has the function,
/// the repository path and `in_app: Some(true)`.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct ErrorCaptureFrame {
    pub filename: String,
    pub lineno: u32,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub colno: Option<u32>,
    /// The function with its type, such as `Store::pay`.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub function: Option<String>,
    /// `true` for the application's own code, `false` for a dependency or the standard library. Leave it out when
    /// you cannot tell.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub in_app: Option<bool>,
}

/// One captured Rust error. By default it carries the error's type and frames only, never its
/// message; opt in to scrubbed, capped messages with [`SiteCollector::with_include_error_message`].
/// `event_id` (32 lower-case hex digits) is generated when unset.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ErrorCaptureEvent {
    pub event_id: Option<String>,
    pub exception_type: String,
    pub frames: Vec<ErrorCaptureFrame>,
    pub mode: ErrorCaptureMode,
    pub environment: String,
    pub release: Option<String>,
    pub correlation_id: Option<String>,
    pub message: Option<String>,
    pub user_key_hash: Option<String>,
    /// The W3C trace the error happened in, 32 lowercase hex characters, so Custd can show the request that failed.
    /// A malformed value is ignored.
    pub trace_id: Option<String>,
    /// The span within that trace, 16 lowercase hex characters.
    pub span_id: Option<String>,
}

struct LimiterState {
    tokens: f64,
    last_refill: Duration,
    concurrent: usize,
}

struct CaptureLimiter {
    clock: Clock,
    refill_per_sec: f64,
    state: Mutex<LimiterState>,
}

impl CaptureLimiter {
    fn new(refill_per_minute: u32, clock: Clock) -> Self {
        let rate = if refill_per_minute == 0 {
            ERROR_CAPTURE_DEFAULT_REFILL_PER_MINUTE
        } else {
            refill_per_minute
        };
        let initial = clock();
        Self {
            clock,
            refill_per_sec: f64::from(rate) / 60.0,
            state: Mutex::new(LimiterState {
                tokens: ERROR_CAPTURE_MAX_CAPTURES,
                last_refill: initial,
                concurrent: 0,
            }),
        }
    }

    fn default_clock() -> Clock {
        let start = Instant::now();
        Arc::new(move || start.elapsed())
    }

    fn try_acquire(&self) -> Result<CaptureGuard<'_>> {
        let mut state = self.state.lock().unwrap_or_else(PoisonError::into_inner);
        let now = (self.clock)();
        if now > state.last_refill {
            let elapsed = now.saturating_sub(state.last_refill).as_secs_f64();
            state.tokens =
                (state.tokens + elapsed * self.refill_per_sec).min(ERROR_CAPTURE_MAX_CAPTURES);
            state.last_refill = now;
        }
        if state.tokens < 1.0 || state.concurrent >= ERROR_CAPTURE_MAX_CONCURRENT {
            return Err(Error::RateLimited(
                "error capture rate or concurrency limit exceeded".to_owned(),
            ));
        }
        state.tokens -= 1.0;
        state.concurrent += 1;
        Ok(CaptureGuard { limiter: self })
    }
}

struct CaptureGuard<'a> {
    limiter: &'a CaptureLimiter,
}

impl Drop for CaptureGuard<'_> {
    fn drop(&mut self) {
        let mut state = self
            .limiter
            .state
            .lock()
            .unwrap_or_else(PoisonError::into_inner);
        state.concurrent = state.concurrent.saturating_sub(1);
    }
}

/// Return the lowercase SHA-256 hex digest of a trimmed user key.
pub fn hash_user_key(user_key: &str) -> String {
    let trimmed = user_key.trim();
    let sum = digest::digest(&digest::SHA256, trimmed.as_bytes());
    sum.as_ref().iter().map(|b| format!("{b:02x}")).collect()
}

/// Scrub secrets and common personal data from an error message and cap at 1024 chars. Names and
/// street addresses are not recognized.
pub fn scrub_error_message(message: &str) -> String {
    let s: String = message.chars().take(SCRUB_MAX_INPUT_LENGTH).collect();
    let s = redact(&s, &AUTHORIZATION_PATTERNS);
    let s = redact_site_keys(&s);
    let s = redact_prefixed_and_kv_secrets(&s);
    let s = redact_emails(&s);
    let s = redact(&s, &PRIVATE_DATA_PATTERNS);
    let s = redact_long_digits(&s);
    s.trim()
        .chars()
        .take(ERROR_CAPTURE_MAX_MESSAGE_LENGTH)
        .collect()
}

/// A Site's write key and one of its allowed origins.
#[derive(Clone)]
pub struct SiteCollector {
    base_url: String,
    write_key: String,
    origin: String,
    default_environment: Option<String>,
    include_error_message: bool,
    limiter: Arc<CaptureLimiter>,
}

impl SiteCollector {
    /// `write_key` is the Site's `site_pk_` key; `origin` is one of the Site's allowed origins.
    pub fn new(
        base_url: impl Into<String>,
        write_key: impl Into<String>,
        origin: impl Into<String>,
    ) -> Result<Self> {
        let write_key = write_key.into();
        let origin = origin.into();
        if !write_key.starts_with(WRITE_KEY_PREFIX) || origin.trim().is_empty() {
            return Err(Error::InvalidInput(
                "a site collector needs a site_pk_ write key and an allowed origin".to_owned(),
            ));
        }
        Ok(Self {
            base_url: trim_base_url(base_url.into()),
            write_key,
            origin,
            default_environment: None,
            include_error_message: false,
            limiter: Arc::new(CaptureLimiter::new(
                ERROR_CAPTURE_DEFAULT_REFILL_PER_MINUTE,
                CaptureLimiter::default_clock(),
            )),
        })
    }

    /// Build a collector from `CUSTD_ERROR_WRITE_KEY` and `CUSTD_API_URL` (defaulting to
    /// `https://api.custd.com`). Fails when `CUSTD_ERROR_WRITE_KEY` is missing or blank.
    /// `environment` defaults to `"production"` when `None`.
    pub fn from_env(origin: impl Into<String>, environment: Option<&str>) -> Result<Self> {
        Self::from_env_with(origin, environment, |name| std::env::var(name).ok())
    }

    fn from_env_with(
        origin: impl Into<String>,
        environment: Option<&str>,
        lookup: impl Fn(&str) -> Option<String>,
    ) -> Result<Self> {
        let write_key = lookup("CUSTD_ERROR_WRITE_KEY")
            .map(|v| v.trim().to_owned())
            .filter(|v| !v.is_empty())
            .ok_or_else(|| Error::InvalidInput("CUSTD_ERROR_WRITE_KEY is required".to_owned()))?;
        let base_url = lookup("CUSTD_API_URL")
            .map(|v| v.trim().to_owned())
            .filter(|v| !v.is_empty())
            .unwrap_or_else(|| DEFAULT_CUSTD_API_URL.to_owned());
        let env = environment
            .filter(|v| !v.trim().is_empty())
            .map(str::to_owned)
            .or_else(|| {
                lookup("CUSTD_ENV")
                    .map(|v| v.trim().to_owned())
                    .filter(|v| !v.is_empty())
            })
            .unwrap_or_else(|| DEFAULT_ENVIRONMENT.to_owned());
        let mut collector = Self::new(base_url, write_key, origin)?;
        collector.default_environment = Some(env);
        Ok(collector)
    }

    /// Replace the refilling token bucket's refill rate (tokens/min) and clock.
    pub fn with_capture_limits(mut self, refill_per_minute: u32, clock: Clock) -> Self {
        self.limiter = Arc::new(CaptureLimiter::new(refill_per_minute, clock));
        self
    }

    /// Control whether scrubbed, capped error messages are sent (off by default).
    pub fn with_include_error_message(mut self, include: bool) -> Self {
        self.include_error_message = include;
        self
    }

    /// The default environment configured by [`SiteCollector::from_env`], if any.
    pub fn default_environment(&self) -> Option<&str> {
        self.default_environment.as_deref()
    }

    /// Collect one event. A receipt that does not acknowledge this event is an error.
    pub fn collect_event(&self, event: &CollectorEvent) -> Result<EventIngestReceipt> {
        let receipt: EventIngestReceipt = self.post("/api/v1/collect/events", event)?;
        check_receipt(&receipt, &event.event_uuid)?;
        Ok(receipt)
    }

    /// Collect a batch of events; every result is checked against the sent events.
    pub fn collect_events(&self, request: &CollectorBatch) -> Result<SendEventsResponse> {
        check_batch_size(request.events.len())?;
        let response = self.post("/api/v1/collect/events/batch", request)?;
        checked_batch(
            request.events.iter().map(|e| e.event_uuid.as_str()),
            response,
        )
    }

    /// Send one error to the Site's error tracking. Any 2xx answer means it was accepted.
    ///
    /// It waits at most two seconds. After no answer, 429 or 5xx it returns the error of this try, and a background
    /// thread sends the same report again, at most three times and only while the process runs. Do not send it again
    /// yourself: without an `event_id` of your own, Custd would count it twice.
    pub fn capture_error(&self, event: &ErrorCaptureEvent) -> Result<()> {
        let body = self.error_envelope(event)?;
        let _guard = self.limiter.try_acquire()?;
        let url = format!("{}{ERROR_ENVELOPE_PATH}", self.base_url);
        let mut request = json_request(Method::Post, url, Vec::new(), None::<&()>)?;
        request
            .headers
            .push(("Content-Type", "text/plain".to_owned()));
        request.body = Some(body.into_bytes());
        let transport = UreqTransport::with_timeout(ERROR_CAPTURE_TIMEOUT);
        let result = transport.send(&request);
        ErrorResender::shared().offer(answer_of(&result), move || {
            answer_of(&transport.send(&request))
        });
        checked(result.map_err(TransportError::into_error)?).map(|_| ())
    }

    fn post<T: serde::de::DeserializeOwned>(&self, path: &str, body: &impl Serialize) -> Result<T> {
        let headers = vec![
            ("Authorization", format!("Bearer {}", self.write_key)),
            ("Origin", self.origin.clone()),
        ];
        let request = json_request(
            Method::Post,
            format!("{}{path}", self.base_url),
            headers,
            Some(body),
        )?;
        decode(&execute(&UreqTransport::new(), &request)?.body)
    }

    /// The three-line envelope: its header with the write-key DSN, the item type, then the event.
    fn error_envelope(&self, event: &ErrorCaptureEvent) -> Result<String> {
        if let Some(hash) = event.user_key_hash.as_deref()
            && !is_lower_hex(hash, 64)
        {
            return Err(Error::InvalidInput(
                "user_key_hash must be 64 lowercase hex characters".to_owned(),
            ));
        }
        let event_id = match &event.event_id {
            Some(id) => id.clone(),
            None => random_event_id()?,
        };
        let mut dsn = Url::parse(&self.base_url)
            .map_err(|_| Error::InvalidInput("the base URL is not a URL".to_owned()))?;
        dsn.set_username(&self.write_key)
            .map_err(|()| Error::InvalidInput("the base URL cannot carry a key".to_owned()))?;
        dsn.set_path("/api/v1/errors/1");
        let environment = if event.environment.is_empty() {
            self.default_environment
                .as_deref()
                .unwrap_or(DEFAULT_ENVIRONMENT)
        } else {
            &event.environment
        };
        let mut body = json!({
            "event_id": event_id,
            "timestamp": unix_seconds(),
            "platform": "rust",
            "level": "error",
            "environment": environment,
            "sdk": {"name": "custd.rust", "version": VERSION},
            "exception": {"values": [{
                "type": event.exception_type,
                "mechanism": {"handled": event.mode == ErrorCaptureMode::Handled},
                "stacktrace": {"frames": event.frames},
            }]},
        });
        if let Some(release) = &event.release {
            body["release"] = json!(release);
        }
        if let Some(correlation_id) = &event.correlation_id {
            body["tags"] = json!({"correlation_id": correlation_id});
        }
        if self.include_error_message
            && let Some(message) = event.message.as_deref()
            && let scrubbed = scrub_error_message(message)
            && !scrubbed.is_empty()
        {
            body["message"] = json!(scrubbed);
            body["exception"]["values"][0]["value"] = json!(scrubbed);
        }
        if let Some(trace_id) = event.trace_id.as_deref().filter(|id| is_lower_hex(id, 32)) {
            body["contexts"] = json!({"trace": {"trace_id": trace_id}});
            if let Some(span_id) = event.span_id.as_deref().filter(|id| is_lower_hex(id, 16)) {
                body["contexts"]["trace"]["span_id"] = json!(span_id);
            }
        }
        if let Some(hash) = &event.user_key_hash {
            body["user"] = json!({"id": hash});
        }
        let header = json!({"event_id": event_id, "dsn": dsn.as_str()});
        Ok(format!("{header}\n{{\"type\":\"event\"}}\n{body}"))
    }
}

fn answer_of(result: &std::result::Result<HttpResponse, TransportError>) -> SendAnswer {
    result.as_ref().map_or_else(
        |_| SendAnswer::default(),
        |response| SendAnswer::new(response.status, response.header("retry-after")),
    )
}

impl fmt::Debug for SiteCollector {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.debug_struct("SiteCollector")
            .field("base_url", &self.base_url)
            .field("write_key", &"<redacted>")
            .field("origin", &self.origin)
            .field("default_environment", &self.default_environment)
            .field("include_error_message", &self.include_error_message)
            .finish()
    }
}

pub(crate) fn is_lower_hex(value: &str, length: usize) -> bool {
    value.len() == length
        && value
            .bytes()
            .all(|b| b.is_ascii_digit() || (b'a'..=b'f').contains(&b))
}

pub(crate) fn is_key_char(b: u8) -> bool {
    b.is_ascii_alphanumeric() || b == b'_' || b == b'-'
}

fn is_word_boundary_before(bytes: &[u8], idx: usize) -> bool {
    idx == 0 || !(bytes[idx - 1].is_ascii_alphanumeric() || bytes[idx - 1] == b'_')
}

fn redact_site_keys(input: &str) -> String {
    let bytes = input.as_bytes();
    let mut out = String::with_capacity(input.len());
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i..].starts_with(WRITE_KEY_PREFIX.as_bytes()) {
            let mut j = i + WRITE_KEY_PREFIX.len();
            if j < bytes.len() && is_key_char(bytes[j]) {
                while j < bytes.len() && is_key_char(bytes[j]) {
                    j += 1;
                }
                out.push_str("[redacted]");
                i = j;
                continue;
            }
        }
        let ch = input[i..].chars().next().unwrap_or('\0');
        out.push(ch);
        i += ch.len_utf8();
    }
    out
}

/// Applied before the other secret rules. The patterns here and below are the same in every SDK.
static AUTHORIZATION_PATTERNS: LazyLock<Vec<(Regex, &str)>> = LazyLock::new(|| {
    compile(&[
        (
            r#"(?i)(?-u:\b)((?:proxy-)?authorization\\?["']?\s*[:=]>?\s*)(?:"[^"]*"|'[^']*'|\\?["']?(?:(?:bearer|basic|digest|negotiate|token|apikey)\s+)?[^\s"',;&)\\]+)"#,
            "${1}[redacted]",
        ),
        (r#"(?i)bearer\s+[^\s"',;]+"#, "[redacted]"),
    ])
});
/// Applied after the secret and email rules.
static PRIVATE_DATA_PATTERNS: LazyLock<Vec<(Regex, &str)>> = LazyLock::new(|| {
    compile(&[
        (
            r#"([A-Za-z][A-Za-z0-9+.-]{1,30}://[^\s?"'<>`]*)\?[^\s"'<>`]+"#,
            "${1}?[query]",
        ),
        (
            r#"([A-Za-z0-9_/.~%-])\?[A-Za-z0-9_.%~\[\]-]+=[^\s"'<>`]*"#,
            "${1}?[query]",
        ),
        (
            r#"(^|[^A-Za-z0-9_.])(?:[-+]?[0-9]{1,3}\.[0-9]{4,}(?:\s{0,3},\s{0,3}|\s{1,3})[-+]?[0-9]{1,3}\.[0-9]{2,}|[-+]?[0-9]{1,3}\.[0-9]{2,}(?:\s{0,3},\s{0,3}|\s{1,3})[-+]?[0-9]{1,3}\.[0-9]{4,})(?-u:\b)"#,
            "${1}[location]",
        ),
        (
            r#"(^|[^A-Za-z0-9_.+-])(?:\+[1-9][0-9]{0,2}[ -]?\([0-9]{1,4}\)[ -]?[0-9]{2,4}(?:[ -][0-9]{2,7}){1,4}|\+[1-9][0-9]{0,2}\)?[ -](?:[0-9]{1,4}(?:[ -][0-9]{2,4}){2,4}|[0-9]{2,4}[ -][0-9]{4,9}|[0-9]{7,12})|\+[2-9][0-9]{3,6}(?:(?:[ -][0-9]{3,4}){2}|[ -][0-9]{5,9})|\+1[2-9][0-9]{2}[ -][0-9]{3}[ -][0-9]{4})(?-u:\b)"#,
            "${1}[phone]",
        ),
        (
            r#"(^|[^A-Za-z0-9_.+-])(?:\(?0[0-9]{1,4}\)?[ -][0-9]{3,4}[ -][0-9]{3,4}|\(?0[0-9]{2,4}\)?[ -][0-9]{6,9}|0[1-9](?:[ -][0-9]{2}){4}|(?:\([0-9]{3}\) ?|[0-9]{3}[ -])[0-9]{3}[ -][0-9]{4})(?-u:\b)"#,
            "${1}[phone]",
        ),
    ])
});

fn compile(patterns: &[(&str, &'static str)]) -> Vec<(Regex, &'static str)> {
    patterns
        .iter()
        .map(|(pattern, marker)| {
            (
                Regex::new(pattern).expect("a valid redaction pattern"),
                *marker,
            )
        })
        .collect()
}

fn redact(input: &str, patterns: &[(Regex, &str)]) -> String {
    patterns
        .iter()
        .fold(input.to_owned(), |text, (pattern, marker)| {
            pattern.replace_all(&text, *marker).into_owned()
        })
}

fn match_kv_secret_end(bytes: &[u8], start: usize) -> Option<usize> {
    const KEYS: &[&[u8]] = &[
        b"api_key",
        b"api-key",
        b"apikey",
        b"access_token",
        b"access-token",
        b"refresh_token",
        b"refresh-token",
        b"id_token",
        b"id-token",
        b"client_secret",
        b"client-secret",
        b"token",
        b"secret",
        b"password",
    ];
    for key in KEYS {
        if bytes[start..].len() > key.len()
            && bytes[start..start + key.len()].eq_ignore_ascii_case(key)
        {
            let mut j = start + key.len();
            while j < bytes.len() && bytes[j].is_ascii_whitespace() {
                j += 1;
            }
            if j < bytes.len() && matches!(bytes[j], b':' | b'=') {
                j += 1;
                while j < bytes.len() && bytes[j].is_ascii_whitespace() {
                    j += 1;
                }
                let val_start = j;
                while j < bytes.len()
                    && !bytes[j].is_ascii_whitespace()
                    && !matches!(bytes[j], b',' | b';' | b'\'' | b'"')
                {
                    j += 1;
                }
                if j > val_start {
                    return Some(j);
                }
            }
        }
    }
    None
}

fn match_prefixed_token_end(bytes: &[u8], start: usize) -> Option<usize> {
    const API_PREFIXES: &[&[u8]] = &[
        b"sk_live_",
        b"sk_test_",
        b"sk_pk_",
        b"pk_live_",
        b"pk_test_",
        b"pk_pk_",
        b"rk_live_",
        b"rk_test_",
        b"rk_pk_",
    ];
    for prefix in API_PREFIXES {
        if bytes[start..].starts_with(prefix) {
            let mut j = start + prefix.len();
            if j < bytes.len() && is_key_char(bytes[j]) {
                while j < bytes.len() && is_key_char(bytes[j]) {
                    j += 1;
                }
                return Some(j);
            }
        }
    }
    const GH_PREFIXES: &[&[u8]] = &[b"ghp_", b"gho_", b"ghu_", b"ghs_", b"ghr_"];
    for prefix in GH_PREFIXES {
        if bytes[start..].starts_with(prefix) {
            let mut j = start + prefix.len();
            while j < bytes.len() && bytes[j].is_ascii_alphanumeric() {
                j += 1;
            }
            if j - (start + prefix.len()) >= 16 {
                return Some(j);
            }
        }
    }
    if bytes[start..].starts_with(b"eyJ") {
        let mut j = start + 3;
        let mut dots = 0;
        while j < bytes.len() && (is_key_char(bytes[j]) || bytes[j] == b'.') {
            if bytes[j] == b'.' {
                dots += 1;
            }
            j += 1;
        }
        if dots == 2 {
            return Some(j);
        }
    }
    None
}

fn redact_prefixed_and_kv_secrets(input: &str) -> String {
    let bytes = input.as_bytes();
    let mut out = String::with_capacity(input.len());
    let mut i = 0;
    while i < bytes.len() {
        if is_word_boundary_before(bytes, i)
            && let Some(end) =
                match_kv_secret_end(bytes, i).or_else(|| match_prefixed_token_end(bytes, i))
        {
            out.push_str("[redacted]");
            i = end;
            continue;
        }
        let ch = input[i..].chars().next().unwrap_or('\0');
        out.push(ch);
        i += ch.len_utf8();
    }
    out
}

fn is_email_local_char(b: u8) -> bool {
    b.is_ascii_alphanumeric() || matches!(b, b'.' | b'_' | b'%' | b'+' | b'-')
}

fn is_email_domain_char(b: u8) -> bool {
    b.is_ascii_alphanumeric() || matches!(b, b'.' | b'-')
}

fn redact_emails(input: &str) -> String {
    let bytes = input.as_bytes();
    let mut out = String::with_capacity(input.len());
    let mut i = 0;
    while i < bytes.len() {
        if is_email_local_char(bytes[i]) {
            let mut at = i;
            while at < bytes.len() && is_email_local_char(bytes[at]) {
                at += 1;
            }
            if at < bytes.len() && bytes[at] == b'@' && at > i {
                let domain_start = at + 1;
                let mut end = domain_start;
                while end < bytes.len() && is_email_domain_char(bytes[end]) {
                    end += 1;
                }
                let domain = &bytes[domain_start..end];
                if let Some(dot) = domain.iter().rposition(|&b| b == b'.')
                    && dot > 0
                    && domain[dot + 1..].len() >= 2
                    && domain[dot + 1..].iter().all(u8::is_ascii_alphabetic)
                {
                    out.push_str("[email]");
                    i = end;
                    continue;
                }
            }
        }
        let ch = input[i..].chars().next().unwrap_or('\0');
        out.push(ch);
        i += ch.len_utf8();
    }
    out
}

fn redact_long_digits(input: &str) -> String {
    let bytes = input.as_bytes();
    let mut out = String::with_capacity(input.len());
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i].is_ascii_digit() {
            let mut j = i;
            while j < bytes.len() && bytes[j].is_ascii_digit() {
                j += 1;
            }
            if j - i >= 8 {
                out.push_str("[number]");
            } else {
                out.push_str(&input[i..j]);
            }
            i = j;
            continue;
        }
        let ch = input[i..].chars().next().unwrap_or('\0');
        out.push(ch);
        i += ch.len_utf8();
    }
    out
}

fn random_event_id() -> Result<String> {
    let mut bytes = [0u8; 16];
    SystemRandom::new()
        .fill(&mut bytes)
        .map_err(|_| Error::Transport("error capture randomness unavailable".to_owned()))?;
    Ok(bytes.iter().map(|b| format!("{b:02x}")).collect())
}

fn unix_seconds() -> f64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_or(0.0, |elapsed| elapsed.as_secs_f64())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn from_env_requires_write_key() {
        let err = SiteCollector::from_env_with("https://app.example", None, |_| None).unwrap_err();
        assert!(matches!(err, Error::InvalidInput(_)), "{err}");

        let err = SiteCollector::from_env_with("https://app.example", None, |k| {
            (k == "CUSTD_ERROR_WRITE_KEY").then(|| "   ".to_owned())
        })
        .unwrap_err();
        assert!(matches!(err, Error::InvalidInput(_)), "{err}");
    }

    #[test]
    fn from_env_reads_url_and_environment_defaults() {
        let key = format!("site_pk_{}", "k".repeat(32));
        let collector = SiteCollector::from_env_with("https://app.example", None, |k| match k {
            "CUSTD_ERROR_WRITE_KEY" => Some(key.clone()),
            _ => None,
        })
        .unwrap();
        assert_eq!(collector.base_url, DEFAULT_CUSTD_API_URL);
        assert_eq!(collector.default_environment(), Some("production"));

        let custom =
            SiteCollector::from_env_with("https://app.example", Some("staging"), |k| match k {
                "CUSTD_ERROR_WRITE_KEY" => Some(key.clone()),
                "CUSTD_API_URL" => Some("http://localhost:8087/".to_owned()),
                _ => None,
            })
            .unwrap();
        assert_eq!(custom.base_url, "http://localhost:8087");
        assert_eq!(custom.default_environment(), Some("staging"));
    }
}

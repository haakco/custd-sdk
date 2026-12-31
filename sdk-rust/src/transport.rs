//! One HTTP exchange, behind a trait so the device flow can be tested without TLS.

use std::io;
use std::io::Read;
use std::time::Duration;

use crate::{Error, SDK_IDENTITY};

/// The largest answer read into memory: the Go SDK's limit for binary admin answers. Streamed
/// downloads are not held in memory and have no cap.
const MAX_RESPONSE_BYTES: u64 = 64 << 20;
const REQUEST_TIMEOUT: Duration = Duration::from_secs(30);
/// How long a streamed download may wait for its answer or for each read; the whole body has no
/// deadline, so a large archive is not cut off while it is still arriving.
const STREAM_STALL_TIMEOUT: Duration = Duration::from_secs(30);

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) enum Method {
    Get,
    Post,
    Put,
    Patch,
    Delete,
}

#[cfg(feature = "testing")]
impl Method {
    pub fn as_str(self) -> &'static str {
        match self {
            Method::Get => "GET",
            Method::Post => "POST",
            Method::Put => "PUT",
            Method::Patch => "PATCH",
            Method::Delete => "DELETE",
        }
    }
}

#[derive(Debug, Clone)]
pub(crate) struct HttpRequest {
    pub method: Method,
    pub url: String,
    pub headers: Vec<(&'static str, String)>,
    pub body: Option<Vec<u8>>,
    pub timeout: Option<Duration>,
}

#[derive(Debug, Clone)]
pub(crate) struct HttpResponse {
    pub status: u16,
    /// Every response header that is valid text, names lowercased.
    pub headers: Vec<(String, String)>,
    pub body: Vec<u8>,
}

impl HttpResponse {
    /// The first value of a response header, matched case-insensitively.
    pub fn header(&self, name: &str) -> Option<&str> {
        first_header(&self.headers, name)
    }
}

/// An answer whose body is read as it arrives rather than into memory.
pub(crate) struct HttpStream {
    pub status: u16,
    /// Every response header that is valid text, names lowercased.
    pub headers: Vec<(String, String)>,
    pub body: Box<dyn Read + Send>,
}

impl HttpStream {
    /// The first value of a response header, matched case-insensitively.
    pub fn header(&self, name: &str) -> Option<&str> {
        first_header(&self.headers, name)
    }

    /// The whole answer in memory, for a non-success status whose problem body is decoded.
    pub fn buffered(self) -> Result<HttpResponse, TransportError> {
        let mut body = Vec::new();
        self.body
            .take(MAX_RESPONSE_BYTES)
            .read_to_end(&mut body)
            .map_err(|error| TransportError::Failed(error.to_string()))?;
        Ok(HttpResponse {
            status: self.status,
            headers: self.headers,
            body,
        })
    }
}

fn first_header<'a>(headers: &'a [(String, String)], name: &str) -> Option<&'a str> {
    headers
        .iter()
        .find(|(key, _)| key.eq_ignore_ascii_case(name))
        .map(|(_, value)| value.as_str())
}

/// A failed exchange. `PreSend` means the request provably never reached the server (name
/// resolution or connect failed), so repeating it cannot repeat a side effect.
#[derive(Debug, Clone)]
pub(crate) enum TransportError {
    PreSend(String),
    Failed(String),
    #[cfg(feature = "testing")]
    UnsupportedFakeRoute {
        method: String,
        path: String,
    },
}

impl TransportError {
    pub fn message(&self) -> String {
        match self {
            TransportError::PreSend(message) | TransportError::Failed(message) => message.clone(),
            #[cfg(feature = "testing")]
            TransportError::UnsupportedFakeRoute { method, path } => {
                format!("unsupported fake route: {method} {path}")
            }
        }
    }

    pub fn into_error(self) -> Error {
        match self {
            TransportError::PreSend(message) | TransportError::Failed(message) => {
                Error::Transport(message)
            }
            #[cfg(feature = "testing")]
            TransportError::UnsupportedFakeRoute { method, path } => {
                Error::UnsupportedFakeRoute(crate::UnsupportedFakeRoute { method, path })
            }
        }
    }
}

pub(crate) trait Transport: Send + Sync {
    fn send(&self, request: &HttpRequest) -> Result<HttpResponse, TransportError>;

    /// Sends a request and returns the answer with its body unread, for downloads too large to
    /// hold in memory.
    fn stream(&self, request: &HttpRequest) -> Result<HttpStream, TransportError>;
}

/// One or more certificate authorities of your own, for an HTTPS server that a public one did not sign, such as the
/// fixture in your tests. They take the place of the public authorities: a certificate that none of them signed is
/// refused, and so is a certificate for another host or one that has expired.
#[cfg(feature = "native-sign-in")]
#[derive(Debug, Clone)]
pub struct TrustedRoot(Vec<ureq::tls::Certificate<'static>>);

#[cfg(feature = "native-sign-in")]
impl TrustedRoot {
    /// Reads every certificate in PEM text and checks its X.509 DER structure.
    pub fn from_pem(pem: &[u8]) -> crate::Result<Self> {
        let mut certificates = Vec::new();
        for item in ureq::tls::parse_pem(pem) {
            let item = item
                .map_err(|error| Error::InvalidInput(format!("read the trusted root: {error}")))?;
            if let ureq::tls::PemItem::Certificate(certificate) = item {
                validate_x509_der(certificate.der())?;
                certificates.push(certificate);
            }
        }
        if certificates.is_empty() {
            return Err(Error::InvalidInput(
                "read the trusted root: no certificate found in PEM".to_owned(),
            ));
        }
        Ok(Self(certificates))
    }
}

#[cfg(feature = "native-sign-in")]
fn validate_x509_der(der: &[u8]) -> crate::Result<()> {
    let invalid = || Error::InvalidInput("read the trusted root: invalid X.509 DER".to_owned());
    let (tag, body, rest) = read_der_tlv(der).ok_or_else(invalid)?;
    if tag != 0x30 || !rest.is_empty() {
        return Err(invalid());
    }
    let (tbs_tag, tbs_body, rest) = read_der_tlv(body).ok_or_else(invalid)?;
    if tbs_tag != 0x30 || count_der_elements(tbs_body).is_none_or(|count| count < 6) {
        return Err(invalid());
    }
    let (alg_tag, alg_body, rest) = read_der_tlv(rest).ok_or_else(invalid)?;
    if alg_tag != 0x30 || count_der_elements(alg_body).is_none_or(|count| count == 0) {
        return Err(invalid());
    }
    let (sig_tag, sig_body, rest) = read_der_tlv(rest).ok_or_else(invalid)?;
    if sig_tag != 0x03 || sig_body.len() < 2 || sig_body[0] > 7 || !rest.is_empty() {
        return Err(invalid());
    }
    Ok(())
}

#[cfg(feature = "native-sign-in")]
fn count_der_elements(mut input: &[u8]) -> Option<usize> {
    let mut count = 0;
    while !input.is_empty() {
        let (_, _, rest) = read_der_tlv(input)?;
        count += 1;
        input = rest;
    }
    Some(count)
}

#[cfg(feature = "native-sign-in")]
fn read_der_tlv(input: &[u8]) -> Option<(u8, &[u8], &[u8])> {
    let (&tag, after_tag) = input.split_first()?;
    let (&len_byte, mut rest) = after_tag.split_first()?;
    let len = if len_byte & 0x80 == 0 {
        usize::from(len_byte)
    } else {
        let count = usize::from(len_byte & 0x7f);
        if count == 0 || count > std::mem::size_of::<usize>() || rest.len() < count {
            return None;
        }
        let (len_bytes, tail) = rest.split_at(count);
        if len_bytes[0] == 0 {
            return None;
        }
        let mut len = 0usize;
        for &byte in len_bytes {
            len = (len << 8) | usize::from(byte);
        }
        if len < 0x80 {
            return None;
        }
        rest = tail;
        len
    };
    if rest.len() < len {
        return None;
    }
    let (value, tail) = rest.split_at(len);
    Some((tag, value, tail))
}

/// The real transport: ureq with rustls, no redirects, and every status returned as a response.
pub(crate) struct UreqTransport {
    agent: ureq::Agent,
}

impl UreqTransport {
    pub fn new() -> Self {
        Self::with_timeout(REQUEST_TIMEOUT)
    }

    pub fn with_timeout(timeout: Duration) -> Self {
        Self::with_tls(timeout, ureq::tls::TlsConfig::default())
    }

    /// Trusts only `root`, or the public authorities without one.
    #[cfg(feature = "native-sign-in")]
    pub fn trusting(root: Option<&TrustedRoot>) -> Self {
        let Some(TrustedRoot(certificates)) = root else {
            return Self::new();
        };
        let roots = ureq::tls::RootCerts::new_with_certs(certificates);
        let tls = ureq::tls::TlsConfig::builder().root_certs(roots).build();
        Self::with_tls(REQUEST_TIMEOUT, tls)
    }

    fn with_tls(timeout: Duration, tls: ureq::tls::TlsConfig) -> Self {
        let config = ureq::Agent::config_builder()
            .http_status_as_error(false)
            .max_redirects(0)
            .timeout_global(Some(timeout))
            .user_agent(SDK_IDENTITY)
            .tls_config(tls)
            .build();
        Self {
            agent: ureq::Agent::new_with_config(config),
        }
    }
}

impl UreqTransport {
    fn run(
        &self,
        request: &HttpRequest,
        streaming: bool,
    ) -> Result<ureq::http::Response<ureq::Body>, TransportError> {
        let mut builder = ureq::http::Request::builder()
            .method(http_method(request.method))
            .uri(&request.url);
        for (name, value) in &request.headers {
            builder = builder.header(*name, value);
        }
        let result = match &request.body {
            Some(body) => builder.body(body.clone()).map(|r| {
                self.agent
                    .run(self.configured(r, streaming, request.timeout))
            }),
            None => builder.body(()).map(|r| {
                self.agent
                    .run(self.configured(r, streaming, request.timeout))
            }),
        };
        result
            .map_err(|error| TransportError::Failed(error.to_string()))?
            .map_err(classify)
    }

    /// A streamed request trades the whole-exchange deadline for stall deadlines; a per-request
    /// timeout overrides the agent's default whole-exchange deadline.
    fn configured<S: ureq::AsSendBody>(
        &self,
        request: ureq::http::Request<S>,
        streaming: bool,
        timeout: Option<Duration>,
    ) -> ureq::http::Request<S> {
        if streaming {
            return self
                .agent
                .configure_request(request)
                .timeout_global(None)
                .timeout_resolve(Some(STREAM_STALL_TIMEOUT))
                .timeout_connect(Some(STREAM_STALL_TIMEOUT))
                .timeout_recv_response(Some(STREAM_STALL_TIMEOUT))
                .timeout_per_read(Some(STREAM_STALL_TIMEOUT))
                .build();
        }
        match timeout {
            Some(limit) => self
                .agent
                .configure_request(request)
                .timeout_global(Some(limit))
                .build(),
            None => request,
        }
    }
}

fn text_headers(response: &ureq::http::Response<ureq::Body>) -> Vec<(String, String)> {
    response
        .headers()
        .iter()
        .filter_map(|(name, value)| {
            Some((name.as_str().to_owned(), value.to_str().ok()?.to_owned()))
        })
        .collect()
}

impl Transport for UreqTransport {
    fn send(&self, request: &HttpRequest) -> Result<HttpResponse, TransportError> {
        let mut response = self.run(request, false)?;
        let headers = text_headers(&response);
        let body = response
            .body_mut()
            .with_config()
            .limit(MAX_RESPONSE_BYTES)
            .read_to_vec()
            .map_err(|error| TransportError::Failed(error.to_string()))?;
        Ok(HttpResponse {
            status: response.status().as_u16(),
            headers,
            body,
        })
    }

    fn stream(&self, request: &HttpRequest) -> Result<HttpStream, TransportError> {
        let response = self.run(request, true)?;
        let headers = text_headers(&response);
        let status = response.status().as_u16();
        Ok(HttpStream {
            status,
            headers,
            body: Box::new(response.into_body().into_reader()),
        })
    }
}

fn http_method(method: Method) -> ureq::http::Method {
    match method {
        Method::Get => ureq::http::Method::GET,
        Method::Post => ureq::http::Method::POST,
        Method::Put => ureq::http::Method::PUT,
        Method::Patch => ureq::http::Method::PATCH,
        Method::Delete => ureq::http::Method::DELETE,
    }
}

fn classify(error: ureq::Error) -> TransportError {
    let pre_send = match &error {
        ureq::Error::HostNotFound | ureq::Error::ConnectionFailed => true,
        ureq::Error::Timeout(timeout) => {
            matches!(timeout, ureq::Timeout::Resolve | ureq::Timeout::Connect)
        }
        ureq::Error::Io(io) => io.kind() == io::ErrorKind::ConnectionRefused,
        _ => false,
    };
    if pre_send {
        TransportError::PreSend(error.to_string())
    } else {
        TransportError::Failed(error.to_string())
    }
}

/// Percent-encodes everything but RFC 3986 unreserved characters, for a path segment or a
/// form/query value.
pub(crate) fn percent_encode(value: &str) -> String {
    let mut encoded = String::with_capacity(value.len());
    for byte in value.bytes() {
        if byte.is_ascii_alphanumeric() || matches!(byte, b'-' | b'.' | b'_' | b'~') {
            encoded.push(byte as char);
        } else {
            encoded.push_str(&format!("%{byte:02X}"));
        }
    }
    encoded
}

/// An `application/x-www-form-urlencoded` body.
pub(crate) fn form_body(fields: &[(&str, &str)]) -> Vec<u8> {
    fields
        .iter()
        .map(|(name, value)| format!("{}={}", percent_encode(name), percent_encode(value)))
        .collect::<Vec<_>>()
        .join("&")
        .into_bytes()
}

/// Reports whether `raw` is an `https://` URL with a host, or an `http://` URL targeting
/// `localhost`, `host.docker.internal`, or a loopback IP address.
pub(crate) fn is_secure_or_local_http(raw: &str) -> bool {
    let Ok(parsed) = url::Url::parse(raw) else {
        return false;
    };
    let Some(host) = parsed.host() else {
        return false;
    };
    match parsed.scheme() {
        "https" => true,
        "http" => match host {
            url::Host::Domain(domain) => {
                domain.eq_ignore_ascii_case("localhost")
                    || domain.eq_ignore_ascii_case("host.docker.internal")
            }
            url::Host::Ipv4(ip) => ip.is_loopback(),
            url::Host::Ipv6(ip) => ip.is_loopback(),
        },
        _ => false,
    }
}

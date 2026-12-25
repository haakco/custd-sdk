use std::fmt;

use crate::device::DeviceLoginError;
use crate::{MachineAccessBlock, Problem};

/// Why a call failed.
#[derive(Debug)]
pub enum Error {
    /// The request did not complete: DNS, connect, TLS, timeout or a broken connection.
    Transport(String),
    /// Custd answered with a non-success status.
    Api(ApiError),
    /// The answer was not the JSON shape this SDK expects.
    Decode(String),
    /// The answer decoded but broke the contract, for example a missing per-row result.
    InvalidResponse(String),
    /// The caller's input cannot be sent.
    InvalidInput(String),
    /// A local client rate or concurrency limit refused the call.
    RateLimited(String),
    /// Device-code login ended without a token.
    DeviceLogin(DeviceLoginError),
    /// An in-memory [`crate::testing::FakeCustd`] received a route it does not implement.
    UnsupportedFakeRoute(UnsupportedFakeRoute),
}

/// Returned by [`crate::testing::FakeCustd`] when a test calls a route the fake does not handle.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct UnsupportedFakeRoute {
    pub method: String,
    pub path: String,
}

impl fmt::Display for UnsupportedFakeRoute {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(
            f,
            "custd fake: unsupported route: {} {}",
            self.method, self.path
        )
    }
}

impl std::error::Error for UnsupportedFakeRoute {}

/// A non-success answer, with its RFC 9457 problem details when Custd sent them.
#[derive(Debug, Clone)]
pub struct ApiError {
    pub status: u16,
    pub problem: Option<Box<Problem>>,
    /// The identifier to quote in a support request: the answer's `X-Request-Id`, else the
    /// problem's `traceId`.
    pub request_id: Option<String>,
}

impl ApiError {
    /// The problem's `code`, such as `app_alert_no_verified_email`, when Custd sent one.
    pub fn code(&self) -> Option<&str> {
        self.problem.as_ref()?.code.as_deref()
    }

    /// The problem's `traceId`: the identifier to quote in a support request.
    pub fn trace_id(&self) -> Option<&str> {
        self.problem.as_ref()?.trace_id.as_deref()
    }

    /// The area and setting that refused a machine, when a machine access setting did.
    pub fn machine_access(&self) -> Option<&MachineAccessBlock> {
        self.problem.as_ref()?.machine_access.as_ref()
    }

    /// How many are in use, when a counted limit refused the call, as
    /// [`crate::AUTH_DOMAIN_LIMIT_REACHED_CODE`] does.
    pub fn used(&self) -> Option<i64> {
        self.problem.as_ref()?.used
    }

    /// How many are allowed, when a counted limit refused the call.
    pub fn limit(&self) -> Option<i64> {
        self.problem.as_ref()?.limit
    }

    /// The RFC 3339 time the same call is possible again, on a refusal that ends by itself, as
    /// [`crate::AUTH_DOMAIN_SET_UP_TOO_OFTEN_CODE`] does.
    pub fn retry_at(&self) -> Option<&str> {
        self.problem.as_ref()?.retry_at.as_deref()
    }

    /// Whether the refused call certainly changed nothing. A 5xx without it is unclear.
    pub fn nothing_changed(&self) -> bool {
        self.problem
            .as_ref()
            .and_then(|problem| problem.nothing_changed)
            .unwrap_or(false)
    }
}

impl fmt::Display for Error {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Error::Transport(message) => write!(f, "custd: request failed: {message}"),
            Error::Api(api) => write!(f, "{api}"),
            Error::Decode(message) => write!(f, "custd: decode response: {message}"),
            Error::InvalidResponse(message) => write!(f, "custd: invalid response: {message}"),
            Error::InvalidInput(message) => write!(f, "custd: invalid input: {message}"),
            Error::RateLimited(message) => write!(f, "custd: rate limited: {message}"),
            Error::DeviceLogin(error) => write!(f, "{error}"),
            Error::UnsupportedFakeRoute(route) => write!(f, "{route}"),
        }
    }
}

impl fmt::Display for ApiError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "custd: HTTP {}", self.status)?;
        let Some(problem) = &self.problem else {
            return Ok(());
        };
        write!(f, ": {}", problem.title)?;
        if let Some(detail) = &problem.detail {
            write!(f, ": {detail}")?;
        }
        Ok(())
    }
}

impl std::error::Error for Error {}

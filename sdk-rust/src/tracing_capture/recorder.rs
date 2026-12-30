//! Decides which traces are sent. Nothing here waits or sends.

use std::sync::{Mutex, PoisonError};
use std::time::{SystemTime, UNIX_EPOCH};

use ring::rand::{SecureRandom, SystemRandom};
use serde_json::Value;

use super::config::TraceConfig;
use super::delivery::Delivery;
use super::otlp;
use super::trace::{Trace, TraceIds};

/// Bounds what one process adds to its sample when everything fails at once.
const MAX_KEPT_PER_MINUTE: u32 = 120;
const MINUTE_NS: u64 = 60_000_000_000;
const MS_NS: u64 = 1_000_000;
/// A job is expected to take longer than a request, so it is slow from this many times the limit.
const JOB_SLOW_FACTOR: u64 = 10;
const TRACE_ID_BYTES: usize = 16;
const SPAN_ID_BYTES: usize = 8;
const UNMATCHED: &str = "unmatched";
/// Any other method is the caller's own text, so it is sent as OpenTelemetry's `_OTHER`.
const METHODS: [&str; 9] = [
    "GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS", "CONNECT", "TRACE",
];
const OTHER_METHOD: &str = "_OTHER";
const SERVER_ERROR: u16 = 500;

/// The paths of health checks and metrics. They are asked often and say nothing about how an application runs.
pub(super) fn is_health_path(path: &str) -> bool {
    matches!(path, "/up" | "/up/" | "/metrics" | "/metrics/")
        || ["/health", "/ready", "/live"].iter().any(|check| {
            path.strip_prefix(check)
                .is_some_and(|rest| matches!(rest, "" | "z") || rest.starts_with('/'))
        })
}

/// What the recorder reads from the outside. `None` means that the system gave no random bytes.
pub(super) struct Sources {
    /// Unix time.
    pub now_ns: Box<dyn Fn() -> u64 + Send + Sync>,
    /// From 0 up to but not including 1.
    pub random: Box<dyn Fn() -> Option<f64> + Send + Sync>,
    /// As many random bytes as asked, in lower-case hexadecimal.
    pub new_id: Box<dyn Fn(usize) -> Option<String> + Send + Sync>,
}

impl Sources {
    pub fn system() -> Self {
        Self {
            now_ns: Box::new(|| {
                let elapsed = SystemTime::now().duration_since(UNIX_EPOCH);
                elapsed.map_or(0, |elapsed| {
                    u64::try_from(elapsed.as_nanos()).unwrap_or(u64::MAX)
                })
            }),
            random: Box::new(|| {
                let bits =
                    u64::from_ne_bytes(random_bytes()?) >> (u64::BITS - f64::MANTISSA_DIGITS);
                Some(bits as f64 / (1_u64 << f64::MANTISSA_DIGITS) as f64)
            }),
            new_id: Box::new(|length| {
                let bytes: [u8; TRACE_ID_BYTES] = random_bytes()?;
                Some(
                    bytes
                        .iter()
                        .take(length)
                        .map(|byte| format!("{byte:02x}"))
                        .collect(),
                )
            }),
        }
    }
}

fn random_bytes<const N: usize>() -> Option<[u8; N]> {
    let mut bytes = [0; N];
    SystemRandom::new().fill(&mut bytes).ok()?;
    Some(bytes)
}

/// Why a trace is sent that chance did not pick. Custd leaves these out of rates.
#[derive(Clone, Copy)]
pub(super) enum KeptReason {
    Error,
    Slow,
}

impl KeptReason {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Error => "error",
            Self::Slow => "slow",
        }
    }
}

/// What a trace is of.
pub(super) enum Work {
    Request {
        method: String,
        /// The template. `None` when no route matched.
        route: Option<String>,
    },
    Job {
        name: String,
    },
}

pub(super) enum Ending {
    /// The status of a request's response.
    Answered(u16),
    /// A job that ended well.
    Done,
    /// An error that nothing turned into a response, or that ended a job. Holds its type.
    Failed(&'static str),
    /// It was stopped before its end, such as when the caller went away.
    Abandoned,
}

/// The OTLP numbers of the span kinds.
#[derive(Clone, Copy, PartialEq, Eq)]
#[repr(u8)]
pub(super) enum SpanKind {
    Server = 2,
    Consumer = 5,
}

/// What a request or a job was and how it ended.
pub(super) struct Outcome {
    pub kind: SpanKind,
    pub name: String,
    pub has_failed: bool,
    pub error_type: Option<&'static str>,
    pub method: Option<&'static str>,
    pub route: Option<String>,
    pub status_code: Option<u16>,
}

impl Outcome {
    /// The error that the application reported names the cause better than the type that came out at the end.
    fn new(work: Work, ending: &Ending, reported_error: Option<&'static str>) -> Self {
        let failure = match ending {
            Ending::Failed(error_type) => Some(*error_type),
            _ => None,
        };
        let error_type = reported_error.or(failure);
        let (method, route) = match work {
            Work::Job { name } => {
                return Self {
                    kind: SpanKind::Consumer,
                    name,
                    has_failed: failure.is_some(),
                    error_type,
                    method: None,
                    route: None,
                    status_code: None,
                };
            }
            Work::Request { method, route } => (method, route),
        };
        let method = METHODS
            .into_iter()
            .find(|known| *known == method)
            .unwrap_or(OTHER_METHOD);
        let route = route
            .filter(|route| !route.is_empty())
            .unwrap_or_else(|| UNMATCHED.to_owned());
        let status_code = match ending {
            Ending::Answered(status) => Some(*status),
            Ending::Failed(_) => Some(SERVER_ERROR),
            Ending::Done | Ending::Abandoned => None,
        };
        Self {
            kind: SpanKind::Server,
            name: format!("{method} {route}"),
            has_failed: status_code.is_some_and(|status| status >= SERVER_ERROR),
            error_type,
            method: Some(method),
            route: Some(route),
            status_code,
        }
    }
}

/// A trace that is to be sent.
pub(super) struct FinishedTrace {
    pub trace: Trace,
    pub outcome: Outcome,
    pub end_ns: u64,
    pub kept: Option<KeptReason>,
}

#[derive(Default)]
struct KeptTraces {
    minute: u64,
    count: u32,
}

pub(super) struct Recorder {
    url: String,
    authorization: String,
    resource: Value,
    sample: f64,
    slow_ns: u64,
    sources: Sources,
    kept: Mutex<KeptTraces>,
}

impl Recorder {
    /// `None` when the key or the server is not valid: tracing is off.
    pub fn new(config: &TraceConfig, sources: Sources) -> Option<Self> {
        Some(Self {
            url: config.url()?,
            authorization: config.authorization(),
            resource: config.resource(),
            sample: config.sample,
            slow_ns: config.slow_ms.saturating_mul(MS_NS),
            sources,
            kept: Mutex::default(),
        })
    }

    pub fn now_ns(&self) -> u64 {
        (self.sources.now_ns)()
    }

    /// The sampled flag of `traceparent` is ignored: callers do not decide what is sent.
    pub fn start(&self, traceparent: Option<&str>) -> Option<Trace> {
        let (trace_id, parent_span_id) = match traceparent.and_then(TraceIds::from_traceparent) {
            Some(caller) => (caller.trace_id, Some(caller.span_id)),
            None => ((self.sources.new_id)(TRACE_ID_BYTES)?, None),
        };
        let ids = TraceIds {
            trace_id,
            span_id: (self.sources.new_id)(SPAN_ID_BYTES)?,
        };
        let is_sampled = (self.sources.random)()? < self.sample;
        Some(Trace::new(ids, parent_span_id, is_sampled, self.now_ns()))
    }

    /// Adds a query that just ended.
    pub fn record_query(&self, trace: &mut Trace, system: &str, sql: &str, duration_ns: u64) {
        let start_ns = self.now_ns().saturating_sub(duration_ns);
        trace.add_query(system, sql, start_ns, duration_ns);
    }

    /// The trace is then sent, also when the request ends well. `None` when this minute's limit leaves no room for it.
    pub fn report_error(&self, trace: &mut Trace, error_type: &'static str) -> Option<TraceIds> {
        trace.reported_error = Some(error_type);
        (trace.is_sampled || self.take_place(trace)).then(|| trace.ids.clone())
    }

    /// `None` when the trace is not to be sent.
    pub fn finish(&self, mut trace: Trace, work: Work, ending: Ending) -> Option<FinishedTrace> {
        let end_ns = self.now_ns();
        let outcome = Outcome::new(work, &ending, trace.reported_error);
        let mut kept = None;
        if !trace.is_sampled {
            kept = Some(self.reason_to_keep(&trace, &outcome, end_ns)?);
            if !self.take_place(&mut trace) {
                return None;
            }
        }
        Some(FinishedTrace {
            trace,
            outcome,
            end_ns,
            kept,
        })
    }

    /// Takes the values out of the queries, so it is work for the background.
    pub fn delivery(&self, finished: &FinishedTrace) -> Option<Delivery> {
        let body = otlp::encode(finished, &self.resource, || {
            (self.sources.new_id)(SPAN_ID_BYTES)
        })?;
        Some(Delivery {
            url: self.url.clone(),
            authorization: self.authorization.clone(),
            body,
        })
    }

    fn reason_to_keep(&self, trace: &Trace, outcome: &Outcome, end_ns: u64) -> Option<KeptReason> {
        if outcome.has_failed || trace.reported_error.is_some() {
            return Some(KeptReason::Error);
        }
        let slow_ns = match outcome.kind {
            SpanKind::Server => self.slow_ns,
            SpanKind::Consumer => self.slow_ns.saturating_mul(JOB_SLOW_FACTOR),
        };
        (end_ns.saturating_sub(trace.start_ns) >= slow_ns).then_some(KeptReason::Slow)
    }

    /// Requests run at the same time, so a trace takes its place when it first needs one and keeps it.
    fn take_place(&self, trace: &mut Trace) -> bool {
        if trace.has_place {
            return true;
        }
        let minute = self.now_ns() / MINUTE_NS;
        let mut kept = self.kept.lock().unwrap_or_else(PoisonError::into_inner);
        if kept.minute != minute {
            *kept = KeptTraces { minute, count: 0 };
        }
        trace.has_place = kept.count < MAX_KEPT_PER_MINUTE;
        kept.count += u32::from(trace.has_place);
        trace.has_place
    }
}

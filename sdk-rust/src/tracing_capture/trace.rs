use crate::site_collector::is_lower_hex;

use super::sql_text::cut_input;

/// One of the 64 spans is the request itself.
const MAX_QUERY_SPANS: usize = 63;

/// A place in a trace, as W3C `traceparent` names it: 32 and 16 lower-case hexadecimal characters.
/// They fit [`ErrorCaptureEvent`](crate::ErrorCaptureEvent)'s fields of the same names.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct TraceIds {
    pub trace_id: String,
    pub span_id: String,
}

impl TraceIds {
    /// The caller's place in a trace, or `None` when the header is malformed.
    pub(super) fn from_traceparent(header: &str) -> Option<Self> {
        let mut parts = header.splitn(5, '-');
        let (version, trace_id) = (parts.next()?, parts.next()?);
        let (span_id, flags) = (parts.next()?, parts.next()?);
        let is_version = is_lower_hex(version, 2) && version != "ff";
        let has_more = parts.next().is_some();
        let is_valid = is_version
            && is_id(trace_id, 32)
            && is_id(span_id, 16)
            && is_lower_hex(flags, 2)
            && !(version == "00" && has_more);
        is_valid.then(|| Self {
            trace_id: trace_id.to_owned(),
            span_id: span_id.to_owned(),
        })
    }
}

fn is_id(value: &str, length: usize) -> bool {
    is_lower_hex(value, length) && value.bytes().any(|byte| byte != b'0')
}

/// One database query. Its text still holds values: only `sql_text` may turn it into something to send.
pub(super) struct Query {
    pub system: String,
    pub sql: String,
    pub start_ns: u64,
    pub duration_ns: u64,
}

/// One running request or job. It counts every query and holds the longest ones.
pub(super) struct Trace {
    pub ids: TraceIds,
    pub parent_span_id: Option<String>,
    pub is_sampled: bool,
    pub start_ns: u64,
    /// The type of the error that the application reported last.
    pub reported_error: Option<&'static str>,
    /// Whether this trace already has its place in the minute's limit.
    pub has_place: bool,
    pub query_count: u64,
    query_ns: u64,
    /// In the order they ran.
    pub longest_queries: Vec<Query>,
}

impl Trace {
    pub fn new(
        ids: TraceIds,
        parent_span_id: Option<String>,
        is_sampled: bool,
        start_ns: u64,
    ) -> Self {
        Self {
            ids,
            parent_span_id,
            is_sampled,
            start_ns,
            reported_error: None,
            has_place: false,
            query_count: 0,
            query_ns: 0,
            longest_queries: Vec::new(),
        }
    }

    pub fn add_query(&mut self, system: &str, sql: &str, start_ns: u64, duration_ns: u64) {
        self.query_count += 1;
        self.query_ns = self.query_ns.saturating_add(duration_ns);
        if self.longest_queries.len() >= MAX_QUERY_SPANS {
            let shortest = self
                .longest_queries
                .iter()
                .enumerate()
                .min_by_key(|(_, query)| query.duration_ns)
                .filter(|(_, query)| query.duration_ns < duration_ns)
                .map(|(index, _)| index);
            let Some(shortest) = shortest else {
                return;
            };
            self.longest_queries.remove(shortest);
        }
        self.longest_queries.push(Query {
            system: system.to_owned(),
            sql: cut_input(sql).to_owned(),
            start_ns,
            duration_ns,
        });
    }

    /// With one decimal.
    pub fn query_duration_ms(&self) -> f64 {
        (self.query_ns as f64 / 100_000.0).round() / 10.0
    }
}

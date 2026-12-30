//! Writes a finished trace as an OTLP/HTTP JSON request.

use serde_json::{Map, Value, json};

use super::recorder::{FinishedTrace, KeptReason, Outcome};
use super::sql_text::without_values;
use super::trace::{Query, TraceIds};

const KIND_CLIENT: u8 = 3;
const STATUS_ERROR: u8 = 2;

/// `None` when `new_id` cannot make an id.
pub(super) fn encode(
    finished: &FinishedTrace,
    resource: &Value,
    new_id: impl Fn() -> Option<String>,
) -> Option<String> {
    let mut spans = vec![root_span(finished)];
    for query in &finished.trace.longest_queries {
        spans.push(query_span(finished, query, new_id()?));
    }
    let body = json!({"resourceSpans": [{"resource": resource, "scopeSpans": [{"spans": spans}]}]});
    Some(body.to_string())
}

fn root_span(finished: &FinishedTrace) -> Value {
    let (trace, outcome) = (&finished.trace, &finished.outcome);
    let Outcome {
        method,
        route,
        status_code,
        ..
    } = outcome;
    let error_type = outcome.error_type.filter(|_| outcome.has_failed);
    let mut span = span(
        &trace.ids,
        trace.parent_span_id.as_deref(),
        &outcome.name,
        outcome.kind as u8,
        (trace.start_ns, finished.end_ns),
        [
            ("http.route", route.as_deref().map(Into::into)),
            ("http.request.method", method.map(Into::into)),
            ("http.response.status_code", status_code.map(Into::into)),
            ("error.type", error_type.map(Into::into)),
            ("db.query.count", Some(trace.query_count.into())),
            ("db.duration_ms", Some(trace.query_duration_ms().into())),
            kept_attribute(finished.kept),
        ],
    );
    if outcome.has_failed {
        span.insert("status".to_owned(), json!({"code": STATUS_ERROR}));
    }
    span.into()
}

fn query_span(finished: &FinishedTrace, query: &Query, span_id: String) -> Value {
    let root = &finished.trace.ids;
    let ids = TraceIds {
        trace_id: root.trace_id.clone(),
        span_id,
    };
    let text = without_values(&query.system, &query.sql);
    span(
        &ids,
        Some(&root.span_id),
        &query.system,
        KIND_CLIENT,
        (
            query.start_ns,
            query.start_ns.saturating_add(query.duration_ns),
        ),
        [
            ("db.system.name", Some(query.system.as_str().into())),
            ("db.query.text", Some(text.into())),
            kept_attribute(finished.kept),
        ],
    )
    .into()
}

fn kept_attribute(kept: Option<KeptReason>) -> (&'static str, Option<Value>) {
    ("custd.trace.kept", kept.map(|kept| kept.as_str().into()))
}

fn span<const N: usize>(
    ids: &TraceIds,
    parent_span_id: Option<&str>,
    name: &str,
    kind: u8,
    (start_ns, end_ns): (u64, u64),
    values: [(&str, Option<Value>); N],
) -> Map<String, Value> {
    let mut span = Map::new();
    let mut set = |key: &str, value: Value| span.insert(key.to_owned(), value);
    set("traceId", ids.trace_id.as_str().into());
    set("spanId", ids.span_id.as_str().into());
    if let Some(parent) = parent_span_id {
        set("parentSpanId", parent.into());
    }
    set("name", name.into());
    set("kind", kind.into());
    set("startTimeUnixNano", start_ns.to_string().into());
    // The system clock can be set back while a request runs, and Custd refuses a span that ends before it starts.
    set("endTimeUnixNano", end_ns.max(start_ns).to_string().into());
    set("attributes", attributes(values));
    span
}

/// OTLP's list of attributes. Values that are absent or empty are left out.
pub(super) fn attributes<const N: usize>(values: [(&str, Option<Value>); N]) -> Value {
    values
        .into_iter()
        .filter_map(|(key, value)| {
            let value = match value? {
                Value::String(text) if text.is_empty() => return None,
                Value::Number(number) if number.is_f64() => json!({"doubleValue": number}),
                Value::Number(number) => json!({"intValue": number.to_string()}),
                text => json!({"stringValue": text}),
            };
            Some(json!({"key": key, "value": value}))
        })
        .collect()
}

//! Traces, logs, service dependencies, route health, incident context and saved queries
//! (Analytics API `/api/v1/telemetry`).
//!
//! Response shapes follow the analytics-api OpenAPI document. The server applies its own default
//! to every request field left unset, so filters send only the fields that are set.

use std::collections::BTreeMap;
use std::time::Duration;

use serde::{Deserialize, Serialize, Serializer};
use serde_json::Value;

use crate::Result;
use crate::api_path::{NO_BODY, api_path};
use crate::client::CustdClient;
use crate::measurement::null_as_empty;
use crate::transport::{Method, percent_encode};

const TELEMETRY: &str = "/api/v1/telemetry";

/// One page of telemetry rows; `source` names the store that answered.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", bound(deserialize = "T: Deserialize<'de>"))]
pub struct TelemetryPage<T> {
    #[serde(default, deserialize_with = "null_as_empty")]
    pub data: Vec<T>,
    pub count: i64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub cursor: Option<String>,
    pub has_more: bool,
    pub source: String,
}

/// One telemetry result; `source` names the store that answered.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TelemetryResult<T> {
    pub data: T,
    pub count: i64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub cursor: Option<String>,
    pub has_more: bool,
    pub source: String,
}

/// One trace with its spans.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TelemetryTraceDetail {
    pub summary: TelemetryTraceSummary,
    #[serde(default, deserialize_with = "null_as_empty")]
    pub spans: Vec<TelemetrySpan>,
    pub source: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TelemetryTraceSummary {
    pub trace_id: String,
    pub service_name: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub http_route: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub status_code: Option<i64>,
    pub start_time: String,
    pub duration_ms: i64,
    pub span_count: i64,
    pub error_count: i64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub release_name: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub commit_sha: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub site_uuid: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TelemetrySpan {
    pub span_id: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub parent_span_id: Option<String>,
    pub service_name: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub route: Option<String>,
    pub start_time: String,
    pub duration_ms: i64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub status_code: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub http_status: Option<i64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub db_system: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub db_sql_shape: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TelemetryLogEntry {
    pub timestamp: String,
    pub service_name: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub severity: Option<String>,
    pub body: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub trace_id: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub route: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub environment: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub commit_sha: Option<String>,
}

/// The calls one service made to another.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TelemetryServiceDependency {
    pub caller_service: String,
    pub callee_service: String,
    pub call_kind: String,
    pub call_count: i64,
    pub error_count: i64,
    pub p50_ms: i64,
    pub p95_ms: i64,
    pub p99_ms: i64,
}

/// A service or route's health. `telemetry_coverage` tells uninstrumented code from healthy code.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TelemetryRuntimeHealth {
    pub service_name: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub route: Option<String>,
    pub telemetry_coverage: String,
    pub error_rate: f64,
    pub p95_ms: i64,
    pub open_errors: i64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub last_seen_at: Option<String>,
}

/// The traces, logs, health and dependencies around one incident.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TelemetryIncidentContext {
    pub anchor: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub trace: Option<TelemetryTraceDetail>,
    #[serde(
        default,
        deserialize_with = "null_as_empty",
        skip_serializing_if = "Vec::is_empty"
    )]
    pub logs: Vec<TelemetryLogEntry>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub health: Option<TelemetryRuntimeHealth>,
    #[serde(
        default,
        deserialize_with = "null_as_empty",
        skip_serializing_if = "Vec::is_empty"
    )]
    pub dependencies: Vec<TelemetryServiceDependency>,
    /// The contract leaves this value's shape open.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub code_evidence: Option<Value>,
    #[serde(
        default,
        deserialize_with = "null_as_empty",
        skip_serializing_if = "Vec::is_empty"
    )]
    pub next_calls: Vec<String>,
}

/// A saved telemetry query; `filter` is the JSON it was saved with.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TelemetrySavedQuery {
    pub query_uuid: String,
    pub query_name: String,
    pub signal_kind: String,
    #[serde(default, deserialize_with = "null_as_empty")]
    pub filter: BTreeMap<String, Value>,
    pub created_at: String,
    pub updated_at: String,
}

/// Saves a telemetry query: a new one without `query_uuid`, otherwise a replacement.
#[derive(Debug, Clone, PartialEq, Default, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UpsertTelemetrySavedQueryRequest {
    #[serde(skip_serializing_if = "Option::is_none")]
    pub query_uuid: Option<String>,
    pub query_name: String,
    pub signal_kind: String,
    pub filter: BTreeMap<String, Value>,
}

/// Narrows a trace search. Times are RFC 3339.
#[derive(Debug, Clone, PartialEq, Eq, Default, Serialize)]
#[serde(rename_all = "PascalCase")]
pub struct TelemetryTraceFilter {
    #[serde(skip_serializing_if = "Option::is_none")]
    pub service_name: Option<String>,
    #[serde(rename = "HTTPRoute", skip_serializing_if = "Option::is_none")]
    pub http_route: Option<String>,
    #[serde(rename = "MinDurationMS", skip_serializing_if = "Option::is_none")]
    pub min_duration_ms: Option<i64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub errors_only: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub from: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub to: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub limit: Option<i64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub cursor: Option<String>,
}

/// Narrows a log search. Times are RFC 3339.
#[derive(Debug, Clone, PartialEq, Eq, Default, Serialize)]
#[serde(rename_all = "PascalCase")]
pub struct TelemetryLogFilter {
    #[serde(skip_serializing_if = "Option::is_none")]
    pub service_name: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub severity: Option<String>,
    #[serde(rename = "TraceID", skip_serializing_if = "Option::is_none")]
    pub trace_id: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub route: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub contains: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub from: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub to: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub limit: Option<i64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub cursor: Option<String>,
}

/// Selects the logs within `window` either side of `anchor` (RFC 3339; now when unset).
#[derive(Debug, Clone, PartialEq, Eq, Default, Serialize)]
#[serde(rename_all = "PascalCase")]
pub struct TelemetryLogContextRequest {
    #[serde(skip_serializing_if = "Option::is_none")]
    pub service_name: Option<String>,
    #[serde(rename = "TraceID", skip_serializing_if = "Option::is_none")]
    pub trace_id: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub anchor: Option<String>,
    #[serde(
        serialize_with = "as_nanoseconds",
        skip_serializing_if = "Option::is_none"
    )]
    pub window: Option<Duration>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub limit: Option<i64>,
}

/// Names an incident by any one of its trace, issue, route, service or Site. Times are RFC 3339.
#[derive(Debug, Clone, PartialEq, Eq, Default, Serialize)]
#[serde(rename_all = "PascalCase")]
pub struct TelemetryIncidentRequest {
    #[serde(rename = "TraceID", skip_serializing_if = "Option::is_none")]
    pub trace_id: Option<String>,
    #[serde(rename = "IssueUUID", skip_serializing_if = "Option::is_none")]
    pub issue_uuid: Option<String>,
    #[serde(rename = "SiteUUID", skip_serializing_if = "Option::is_none")]
    pub site_uuid: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub service: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub route: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub from: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub to: Option<String>,
}

/// Selects the service and route whose health to read.
#[derive(Debug, Clone, PartialEq, Eq, Default)]
pub struct TelemetryRuntimeHealthQuery {
    pub service: Option<String>,
    pub route: Option<String>,
    /// 1 to 720; 24 when unset.
    pub window_hours: Option<i64>,
}

impl CustdClient {
    /// Read one trace and its spans.
    pub fn get_telemetry_trace(
        &self,
        trace_id: &str,
    ) -> Result<TelemetryResult<TelemetryTraceDetail>> {
        let path = format!("{TELEMETRY}/traces/{}", percent_encode(trace_id));
        self.call(Method::Get, &path, NO_BODY)
    }

    /// Search trace summaries.
    pub fn search_telemetry_traces(
        &self,
        filter: &TelemetryTraceFilter,
    ) -> Result<TelemetryPage<TelemetryTraceSummary>> {
        let path = format!("{TELEMETRY}/traces/search");
        self.call(Method::Post, &path, Some(filter))
    }

    /// Search telemetry logs.
    pub fn search_telemetry_logs(
        &self,
        filter: &TelemetryLogFilter,
    ) -> Result<TelemetryPage<TelemetryLogEntry>> {
        let path = format!("{TELEMETRY}/logs/search");
        self.call(Method::Post, &path, Some(filter))
    }

    /// Read the logs around one moment.
    pub fn get_telemetry_log_context(
        &self,
        request: &TelemetryLogContextRequest,
    ) -> Result<TelemetryPage<TelemetryLogEntry>> {
        let path = format!("{TELEMETRY}/logs/context");
        self.call(Method::Post, &path, Some(request))
    }

    /// List the calls between services from `from` to `to` (RFC 3339); the last 24 hours when unset.
    pub fn get_telemetry_dependencies(
        &self,
        from: Option<&str>,
        to: Option<&str>,
    ) -> Result<TelemetryPage<TelemetryServiceDependency>> {
        let path = api_path(
            format!("{TELEMETRY}/dependencies"),
            &[
                ("from", from.map(str::to_owned)),
                ("to", to.map(str::to_owned)),
            ],
            None,
        );
        self.call(Method::Get, &path, NO_BODY)
    }

    /// Read a service or route's health and telemetry coverage.
    pub fn get_telemetry_runtime_health(
        &self,
        query: &TelemetryRuntimeHealthQuery,
    ) -> Result<TelemetryResult<TelemetryRuntimeHealth>> {
        let path = api_path(
            format!("{TELEMETRY}/health"),
            &[
                ("service", query.service.clone()),
                ("route", query.route.clone()),
                (
                    "windowHours",
                    query.window_hours.map(|hours| hours.to_string()),
                ),
            ],
            None,
        );
        self.call(Method::Get, &path, NO_BODY)
    }

    /// Read the traces, logs, health and dependencies around one incident.
    pub fn get_telemetry_incident_context(
        &self,
        request: &TelemetryIncidentRequest,
    ) -> Result<TelemetryIncidentContext> {
        let path = format!("{TELEMETRY}/incidents");
        self.call(Method::Post, &path, Some(request))
    }

    /// List saved telemetry queries.
    pub fn list_telemetry_saved_queries(&self) -> Result<TelemetryPage<TelemetrySavedQuery>> {
        let path = format!("{TELEMETRY}/saved-queries");
        self.call(Method::Get, &path, NO_BODY)
    }

    /// Save a telemetry query.
    pub fn upsert_telemetry_saved_query(
        &self,
        request: &UpsertTelemetrySavedQueryRequest,
    ) -> Result<TelemetrySavedQuery> {
        let path = format!("{TELEMETRY}/saved-queries");
        self.call(Method::Post, &path, Some(request))
    }

    /// Delete a saved telemetry query.
    pub fn delete_telemetry_saved_query(&self, query_uuid: &str) -> Result<()> {
        let path = format!("{TELEMETRY}/saved-queries/{}", percent_encode(query_uuid));
        self.call(Method::Delete, &path, NO_BODY)
    }
}

/// The server reads the window as a whole number of nanoseconds.
fn as_nanoseconds<S: Serializer>(
    window: &Option<Duration>,
    serializer: S,
) -> std::result::Result<S::Ok, S::Error> {
    window
        .map(|window| i64::try_from(window.as_nanos()))
        .transpose()
        .map_err(serde::ser::Error::custom)?
        .serialize(serializer)
}

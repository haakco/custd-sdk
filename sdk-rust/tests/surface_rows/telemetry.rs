use custd_sdk::{
    TelemetryIncidentContext, TelemetryIncidentRequest, TelemetryLogContextRequest,
    TelemetryLogEntry, TelemetryLogFilter, TelemetryPage, TelemetryResult, TelemetryRuntimeHealth,
    TelemetryRuntimeHealthQuery, TelemetrySavedQuery, TelemetryServiceDependency,
    TelemetryTraceDetail, TelemetryTraceFilter, TelemetryTraceSummary,
    UpsertTelemetrySavedQueryRequest,
};

use super::round_trip;
use crate::{Row, bodiless, row};

pub fn rows() -> Vec<Row> {
    vec![
        row(
            "analytics-api GET /api/v1/telemetry/traces/{traceId}",
            "/api/v1/telemetry/traces/t-1",
            |c| drop(c.custd.get_telemetry_trace("t-1")),
            round_trip::<TelemetryResult<TelemetryTraceDetail>>,
        ),
        row(
            "analytics-api POST /api/v1/telemetry/traces/search",
            "/api/v1/telemetry/traces/search",
            |c| {
                drop(
                    c.custd
                        .search_telemetry_traces(&TelemetryTraceFilter::default()),
                )
            },
            round_trip::<TelemetryPage<TelemetryTraceSummary>>,
        ),
        row(
            "analytics-api POST /api/v1/telemetry/logs/search",
            "/api/v1/telemetry/logs/search",
            |c| {
                drop(
                    c.custd
                        .search_telemetry_logs(&TelemetryLogFilter::default()),
                )
            },
            round_trip::<TelemetryPage<TelemetryLogEntry>>,
        ),
        row(
            "analytics-api POST /api/v1/telemetry/logs/context",
            "/api/v1/telemetry/logs/context",
            |c| {
                drop(
                    c.custd
                        .get_telemetry_log_context(&TelemetryLogContextRequest::default()),
                )
            },
            round_trip::<TelemetryPage<TelemetryLogEntry>>,
        ),
        row(
            "analytics-api GET /api/v1/telemetry/dependencies",
            "/api/v1/telemetry/dependencies?from=f-1&to=t-1",
            |c| drop(c.custd.get_telemetry_dependencies(Some("f-1"), Some("t-1"))),
            round_trip::<TelemetryPage<TelemetryServiceDependency>>,
        ),
        row(
            "analytics-api GET /api/v1/telemetry/health",
            "/api/v1/telemetry/health?service=api&route=r-1&windowHours=48",
            |c| {
                drop(
                    c.custd
                        .get_telemetry_runtime_health(&TelemetryRuntimeHealthQuery {
                            service: Some("api".to_owned()),
                            route: Some("r-1".to_owned()),
                            window_hours: Some(48),
                        }),
                )
            },
            round_trip::<TelemetryResult<TelemetryRuntimeHealth>>,
        ),
        row(
            "analytics-api POST /api/v1/telemetry/incidents",
            "/api/v1/telemetry/incidents",
            |c| {
                drop(
                    c.custd
                        .get_telemetry_incident_context(&TelemetryIncidentRequest::default()),
                )
            },
            round_trip::<TelemetryIncidentContext>,
        ),
        row(
            "analytics-api GET /api/v1/telemetry/saved-queries",
            "/api/v1/telemetry/saved-queries",
            |c| drop(c.custd.list_telemetry_saved_queries()),
            round_trip::<TelemetryPage<TelemetrySavedQuery>>,
        ),
        row(
            "analytics-api POST /api/v1/telemetry/saved-queries",
            "/api/v1/telemetry/saved-queries",
            |c| {
                drop(
                    c.custd
                        .upsert_telemetry_saved_query(&UpsertTelemetrySavedQueryRequest::default()),
                )
            },
            round_trip::<TelemetrySavedQuery>,
        ),
        bodiless(
            "analytics-api DELETE /api/v1/telemetry/saved-queries/{queryUuid}",
            "/api/v1/telemetry/saved-queries/q-1",
            |c| drop(c.custd.delete_telemetry_saved_query("q-1")),
        ),
    ]
}

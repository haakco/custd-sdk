use custd_sdk::{
    AgentUsage, LogRule, LogRuleDefinition, LogRuleMatch, LogRuleMatchBy, LogRulePage,
    LogRulePreview, ResourceUsageRange, ResourceUsageSpeed, TelemetryFindingsReport,
    TelemetryIncidentContext, TelemetryIncidentRequest, TelemetryLogContextRequest,
    TelemetryLogEntryPage, TelemetryLogFilter, TelemetryMetricLabelsQuery,
    TelemetryMetricLabelsResult, TelemetryMetricListQuery, TelemetryMetricPage,
    TelemetryMetricQuery, TelemetryMetricSeriesResult, TelemetryReleaseComparison, TelemetryRoute,
    TelemetryRuntimeHealthLookup, TelemetryRuntimeHealthResult, TelemetrySavedQuery,
    TelemetrySavedQueryPage, TelemetryServiceDependencyPage, TelemetrySystemKind,
    TelemetrySystemListQuery, TelemetrySystemLive, TelemetrySystemPage, TelemetrySystemUsage,
    TelemetrySystemUsageListQuery, TelemetrySystemUsagePage, TelemetryTraceDetailResult,
    TelemetryTraceFilter, TelemetryTraceSummaryPage, UpsertTelemetrySavedQueryRequest,
};

use super::round_trip;
use crate::surface_conformance::{Row, bodiless, row};

fn job_done() -> LogRuleDefinition {
    LogRuleDefinition {
        r#match: LogRuleMatch {
            by: LogRuleMatchBy::Event,
            value: "job.done".to_owned(),
            field: None,
        },
        number: None,
        service: None,
        split_by: None,
        unit: None,
    }
}

pub fn rows() -> Vec<Row> {
    vec![
        row(
            "analytics-api GET /api/v1/telemetry/traces/{traceId}",
            "/api/v1/telemetry/traces/t-1",
            |c| drop(c.custd.get_telemetry_trace("t-1")),
            round_trip::<TelemetryTraceDetailResult>,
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
            round_trip::<TelemetryTraceSummaryPage>,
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
            round_trip::<TelemetryLogEntryPage>,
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
            round_trip::<TelemetryLogEntryPage>,
        ),
        row(
            "analytics-api GET /api/v1/telemetry/metrics",
            "/api/v1/telemetry/metrics?search=cpu&cursor=c-1&limit=10",
            |c| {
                drop(c.custd.list_telemetry_metrics(&TelemetryMetricListQuery {
                    search: Some("cpu".into()),
                    cursor: Some("c-1".into()),
                    limit: Some(10),
                }))
            },
            round_trip::<TelemetryMetricPage>,
        ),
        row(
            "analytics-api GET /api/v1/telemetry/metrics/labels",
            "/api/v1/telemetry/metrics/labels?metric=m-1&label=state&limit=10",
            |c| {
                drop(
                    c.custd
                        .list_telemetry_metric_labels(&TelemetryMetricLabelsQuery {
                            metric: "m-1".into(),
                            label: Some("state".into()),
                            limit: Some(10),
                        }),
                )
            },
            round_trip::<TelemetryMetricLabelsResult>,
        ),
        row(
            "analytics-api POST /api/v1/telemetry/metrics/query",
            "/api/v1/telemetry/metrics/query",
            |c| {
                drop(c.custd.query_telemetry_metric(&TelemetryMetricQuery {
                    metric: "m-1".into(),
                    ..Default::default()
                }))
            },
            round_trip::<TelemetryMetricSeriesResult>,
        ),
        row(
            "analytics-api GET /api/v1/telemetry/systems",
            "/api/v1/telemetry/systems?search=web&cursor=c-1&kind=host&environment=prod&limit=10",
            |c| {
                drop(c.custd.list_telemetry_systems(&TelemetrySystemListQuery {
                    search: Some("web".into()),
                    cursor: Some("c-1".into()),
                    kind: Some(TelemetrySystemKind::Host),
                    environment: Some("prod".into()),
                    limit: Some(10),
                }))
            },
            round_trip::<TelemetrySystemPage>,
        ),
        row(
            "analytics-api GET /api/v1/telemetry/systems/{systemId}/usage",
            "/api/v1/telemetry/systems/s-1/usage?range=24h",
            |c| {
                drop(
                    c.custd
                        .get_telemetry_system_usage("s-1", Some(ResourceUsageRange::Day)),
                )
            },
            round_trip::<TelemetrySystemUsage>,
        ),
        row(
            "analytics-api GET /api/v1/telemetry/systems/{systemId}/live",
            "/api/v1/telemetry/systems/s-1/live?speed=fastest",
            |c| {
                drop(
                    c.custd
                        .get_telemetry_system_live("s-1", Some(ResourceUsageSpeed::Fastest)),
                )
            },
            round_trip::<TelemetrySystemLive>,
        ),
        row(
            "analytics-api GET /api/v1/telemetry/system-usage",
            "/api/v1/telemetry/system-usage?search=web&cursor=c-1&kind=host&environment=prod&limit=10&range=7d",
            |c| {
                drop(
                    c.custd
                        .list_telemetry_system_usage(&TelemetrySystemUsageListQuery {
                            search: Some("web".into()),
                            cursor: Some("c-1".into()),
                            kind: Some(TelemetrySystemKind::Host),
                            environment: Some("prod".into()),
                            limit: Some(10),
                            range: Some(ResourceUsageRange::Week),
                        }),
                )
            },
            round_trip::<TelemetrySystemUsagePage>,
        ),
        row(
            "analytics-api GET /api/v1/telemetry/agent-usage",
            "/api/v1/telemetry/agent-usage?days=30&harness=claude-code&model=m-1&repository=acme%2Fshop",
            |c| {
                drop(c.custd.get_agent_usage(
                    Some(30),
                    Some("claude-code"),
                    Some("m-1"),
                    Some("acme/shop"),
                ))
            },
            round_trip::<AgentUsage>,
        ),
        row(
            "analytics-api GET /api/v1/telemetry/findings",
            "/api/v1/telemetry/findings?windowHours=48&service=api",
            |c| drop(c.custd.list_telemetry_findings(Some(48), Some("api"))),
            round_trip::<TelemetryFindingsReport>,
        ),
        row(
            "analytics-api GET /api/v1/telemetry/releases/compare",
            "/api/v1/telemetry/releases/compare?windowHours=48&release=v1&repository=acme%2Fshop",
            |c| {
                drop(
                    c.custd
                        .compare_telemetry_release(Some(48), Some("v1"), Some("acme/shop")),
                )
            },
            round_trip::<TelemetryReleaseComparison>,
        ),
        row(
            "analytics-api GET /api/v1/telemetry/log-rules",
            "/api/v1/telemetry/log-rules",
            |c| drop(c.custd.list_log_rules()),
            round_trip::<LogRulePage>,
        ),
        row(
            "analytics-api POST /api/v1/telemetry/log-rules/preview",
            "/api/v1/telemetry/log-rules/preview?windowHours=48",
            |c| drop(c.custd.preview_log_rule(&job_done(), Some(48))),
            round_trip::<LogRulePreview>,
        ),
        row(
            "analytics-api PUT /api/v1/telemetry/log-rules/{name}",
            "/api/v1/telemetry/log-rules/jobs.done",
            |c| drop(c.custd.save_log_rule("jobs.done", &job_done())),
            round_trip::<LogRule>,
        ),
        bodiless(
            "analytics-api DELETE /api/v1/telemetry/log-rules/{name}",
            "/api/v1/telemetry/log-rules/jobs.done",
            |c| drop(c.custd.delete_log_rule("jobs.done")),
        ),
        row(
            "analytics-api GET /api/v1/telemetry/dependencies",
            "/api/v1/telemetry/dependencies?from=f-1&to=t-1",
            |c| drop(c.custd.get_telemetry_dependencies(Some("f-1"), Some("t-1"))),
            round_trip::<TelemetryServiceDependencyPage>,
        ),
        row(
            "analytics-api POST /api/v1/telemetry/health/lookup",
            "/api/v1/telemetry/health/lookup",
            |c| {
                drop(
                    c.custd
                        .get_telemetry_runtime_health(&TelemetryRuntimeHealthLookup {
                            routes: vec![TelemetryRoute {
                                route: "/cases".to_owned(),
                                method: Some("GET".to_owned()),
                            }],
                            service_name: Some("api".to_owned()),
                            window_hours: Some(48),
                        }),
                )
            },
            round_trip::<TelemetryRuntimeHealthResult>,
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
            round_trip::<TelemetrySavedQueryPage>,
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

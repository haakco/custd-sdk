//! Surface conformance rows for metric and log alerting.

use std::collections::BTreeMap;

use custd_sdk::{
    ActiveAlertList, ActiveAlertState, AlertConditionConfig, AlertConditionOperator,
    AlertConditionType, AlertDryRunResult, AlertHistory, AlertHistoryQuery, AlertMetricAggregate,
    AlertQueryConfig, AlertQuietTime, AlertQuietTimeList, AlertRule, AlertRuleList, AlertSeverity,
    AlertSilence, AlertSilenceList, AlertSourceType, AlertState, CreateAlertQuietTimeRequest,
    CreateAlertRuleRequest, CreateAlertSilenceRequest, UpdateAlertQuietTimeRequest,
    UpdateAlertRuleRequest,
};

use super::round_trip;
use crate::surface_conformance::{Row, bodiless, row};

pub fn rows() -> Vec<Row> {
    vec![
        row(
            "alerts-api GET /api/v1/alerts/active",
            "/api/v1/alerts/active?ruleUuid=rule-1&state=firing",
            |c| {
                let _ = c
                    .custd
                    .list_active_alerts(Some("rule-1"), Some(ActiveAlertState::Firing));
            },
            round_trip::<ActiveAlertList>,
        ),
        row(
            "alerts-api GET /api/v1/alerts/history",
            "/api/v1/alerts/history?ruleUuid=rule-1&state=firing&suppressedOnly=true&from=2026-11-20T06%3A00%3A00Z&to=2026-11-21T06%3A00%3A00Z&limit=50&offset=0",
            |c| {
                let _ = c.custd.list_alert_history(&AlertHistoryQuery {
                    rule_uuid: Some("rule-1".to_owned()),
                    state: Some(AlertState::Firing),
                    suppressed_only: Some(true),
                    from: Some("2026-11-20T06:00:00Z".to_owned()),
                    to: Some("2026-11-21T06:00:00Z".to_owned()),
                    limit: Some(50),
                    offset: Some(0),
                });
            },
            round_trip::<AlertHistory>,
        ),
        row(
            "alerts-api GET /api/v1/alerts/quiet-times",
            "/api/v1/alerts/quiet-times",
            |c| {
                let _ = c.custd.list_alert_quiet_times();
            },
            round_trip::<AlertQuietTimeList>,
        ),
        row(
            "alerts-api POST /api/v1/alerts/quiet-times",
            "/api/v1/alerts/quiet-times",
            |c| {
                let _ = c.custd.create_alert_quiet_time(&quiet_time_request());
            },
            round_trip::<AlertQuietTime>,
        ),
        row(
            "alerts-api GET /api/v1/alerts/quiet-times/{uuid}",
            "/api/v1/alerts/quiet-times/qt-1",
            |c| {
                let _ = c.custd.get_alert_quiet_time("qt-1");
            },
            round_trip::<AlertQuietTime>,
        ),
        row(
            "alerts-api PATCH /api/v1/alerts/quiet-times/{uuid}",
            "/api/v1/alerts/quiet-times/qt-1",
            |c| {
                let _ = c.custd.update_alert_quiet_time(
                    "qt-1",
                    &UpdateAlertQuietTimeRequest {
                        name: Some("Updated quiet time".to_owned()),
                        enabled: Some(true),
                        ..Default::default()
                    },
                );
            },
            round_trip::<AlertQuietTime>,
        ),
        bodiless(
            "alerts-api DELETE /api/v1/alerts/quiet-times/{uuid}",
            "/api/v1/alerts/quiet-times/qt-1",
            |c| {
                let _ = c.custd.delete_alert_quiet_time("qt-1");
            },
        ),
        row(
            "alerts-api GET /api/v1/alerts/rules",
            "/api/v1/alerts/rules",
            |c| {
                let _ = c.custd.list_alert_rules();
            },
            round_trip::<AlertRuleList>,
        ),
        row(
            "alerts-api POST /api/v1/alerts/rules",
            "/api/v1/alerts/rules",
            |c| {
                let _ = c.custd.create_alert_rule(&rule_request());
            },
            round_trip::<AlertRule>,
        ),
        row(
            "alerts-api POST /api/v1/alerts/rules/evaluate",
            "/api/v1/alerts/rules/evaluate",
            |c| {
                let _ = c.custd.evaluate_alert_rule(&rule_request());
            },
            round_trip::<AlertDryRunResult>,
        ),
        row(
            "alerts-api GET /api/v1/alerts/rules/{uuid}",
            "/api/v1/alerts/rules/rule-1",
            |c| {
                let _ = c.custd.get_alert_rule("rule-1");
            },
            round_trip::<AlertRule>,
        ),
        row(
            "alerts-api PATCH /api/v1/alerts/rules/{uuid}",
            "/api/v1/alerts/rules/rule-1",
            |c| {
                let _ = c.custd.update_alert_rule(
                    "rule-1",
                    &UpdateAlertRuleRequest {
                        name: Some("Updated rule".to_owned()),
                        enabled: Some(true),
                        ..Default::default()
                    },
                );
            },
            round_trip::<AlertRule>,
        ),
        bodiless(
            "alerts-api DELETE /api/v1/alerts/rules/{uuid}",
            "/api/v1/alerts/rules/rule-1",
            |c| {
                let _ = c.custd.delete_alert_rule("rule-1");
            },
        ),
        row(
            "alerts-api POST /api/v1/alerts/rules/{uuid}/test",
            "/api/v1/alerts/rules/rule-1/test",
            |c| {
                let _ = c.custd.test_alert_rule("rule-1");
            },
            round_trip::<AlertDryRunResult>,
        ),
        row(
            "alerts-api GET /api/v1/alerts/silences",
            "/api/v1/alerts/silences?activeOnly=true",
            |c| {
                let _ = c.custd.list_alert_silences(Some(true));
            },
            round_trip::<AlertSilenceList>,
        ),
        row(
            "alerts-api POST /api/v1/alerts/silences",
            "/api/v1/alerts/silences",
            |c| {
                let _ = c.custd.create_alert_silence(&CreateAlertSilenceRequest {
                    starts_at: "2026-11-20T06:00:00Z".to_owned(),
                    ends_at: "2026-11-21T06:00:00Z".to_owned(),
                    reason: "Planned maintenance".to_owned(),
                    match_labels: BTreeMap::new(),
                    rule_uuid: Some("rule-1".to_owned()),
                });
            },
            round_trip::<AlertSilence>,
        ),
        row(
            "alerts-api GET /api/v1/alerts/silences/{uuid}",
            "/api/v1/alerts/silences/sil-1",
            |c| {
                let _ = c.custd.get_alert_silence("sil-1");
            },
            round_trip::<AlertSilence>,
        ),
        bodiless(
            "alerts-api DELETE /api/v1/alerts/silences/{uuid}",
            "/api/v1/alerts/silences/sil-1",
            |c| {
                let _ = c.custd.revoke_alert_silence("sil-1");
            },
        ),
    ]
}

fn rule_request() -> CreateAlertRuleRequest {
    CreateAlertRuleRequest {
        name: "High error rate".to_owned(),
        source_type: AlertSourceType::Metric,
        condition_type: AlertConditionType::Threshold,
        severity: AlertSeverity::Critical,
        query_config: AlertQueryConfig {
            metric: Some("http.server.errors".to_owned()),
            aggregate: Some(AlertMetricAggregate::Rate),
            service_name: Some("api".to_owned()),
            ..Default::default()
        },
        condition_config: AlertConditionConfig {
            operator: Some(AlertConditionOperator::Gt),
            threshold: Some(0.05),
            ..Default::default()
        },
        eval_interval_seconds: 60,
        window_seconds: 300,
        description: None,
        enabled: None,
        for_duration_seconds: None,
        group_by_labels: Vec::new(),
        group_interval_seconds: None,
        group_wait_seconds: None,
        quiet_time_uuids: Vec::new(),
        repeat_interval_seconds: None,
        send_recovery: None,
    }
}

fn quiet_time_request() -> CreateAlertQuietTimeRequest {
    CreateAlertQuietTimeRequest {
        name: "Overnight maintenance".to_owned(),
        timezone: "Africa/Johannesburg".to_owned(),
        days_of_week: vec![0, 6],
        start_minute: 0,
        end_minute: 360,
        enabled: None,
        match_labels: BTreeMap::new(),
    }
}

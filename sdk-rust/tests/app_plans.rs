use custd_sdk::{
    APP_ITEM_KIND_PLAN, AppForecastInterval, AppItemPlan, AppItemRead, AppPlan, AppPlanForecast,
    AppPlanPart, AppPlanPartForecast, AppPlanPartUpdate, AppPlanProgressBand, AppPlanProgressPoint,
    AppPlanUpdate,
};

#[test]
fn plan_and_update_json_round_trip() {
    assert_eq!(APP_ITEM_KIND_PLAN, "plan");

    let share = "s".repeat(43);
    let plan = AppItemPlan {
        name: Some("Launch".to_owned()),
        revision: 2,
        deadline: Some("2026-12-11T00:00:00Z".to_owned()),
        parts: vec![
            AppPlanPart {
                item_uuid: "11111111-2222-4333-8444-555555555555".to_owned(),
                required: false,
                prerequisites: vec![],
                missing: Some(false),
                duration_min_days: None,
                duration_max_days: None,
                duration_started_at: None,
            },
            AppPlanPart {
                item_uuid: "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee".to_owned(),
                required: true,
                prerequisites: vec!["11111111-2222-4333-8444-555555555555".to_owned()],
                missing: None,
                duration_min_days: Some(3.0),
                duration_max_days: Some(5.5),
                duration_started_at: Some("2026-12-01T00:00:00Z".to_owned()),
            },
        ],
    };

    let wire = serde_json::to_string(&plan).unwrap();
    let value: serde_json::Value = serde_json::from_str(&wire).unwrap();
    assert_eq!(value["name"], "Launch");
    assert_eq!(value["revision"], 2);
    assert_eq!(value["parts"][1]["durationMinDays"], 3.0);
    assert_eq!(value["parts"][1]["durationMaxDays"], 5.5);
    assert_eq!(
        value["parts"][1]["durationStartedAt"],
        "2026-12-01T00:00:00Z"
    );
    assert!(value["parts"][0].get("durationMinDays").is_none());
    assert!(value["parts"][0].get("durationStartedAt").is_none());

    let decoded: AppItemPlan = serde_json::from_str(&wire).unwrap();
    assert_eq!(decoded, plan);

    // Explicit null duration bounds from JS decode to None.
    let js_wire = r#"{"name":"Launch","revision":2,"deadline":"2026-12-11T00:00:00Z","parts":[{"itemUuid":"11111111-2222-4333-8444-555555555555","required":false,"prerequisites":null,"missing":false,"durationMinDays":null,"durationMaxDays":null,"durationStartedAt":null}]}"#;
    let from_js: AppItemPlan = serde_json::from_str(js_wire).unwrap();
    assert_eq!(from_js.parts.len(), 1);
    assert_eq!(from_js.parts[0].prerequisites, Vec::<String>::new());
    assert_eq!(from_js.parts[0].missing, Some(false));
    assert_eq!(from_js.parts[0].duration_min_days, None);
    assert_eq!(from_js.parts[0].duration_max_days, None);
    assert_eq!(from_js.parts[0].duration_started_at, None);

    // AppItemRead decodes the plan field alongside the item envelope.
    let item_read_wire = format!(
        r#"{{"item":{{"itemUuid":"99999999-2222-4333-8444-555555555555","kind":"plan","role":"owner","ownership":"yours","version":2,"idleExpirySeconds":604800,"updatedAt":"2026-12-01T00:00:00Z","expiresAt":"2026-12-08T00:00:00Z"}},"plan":{wire}}}"#
    );
    let item_read: AppItemRead = serde_json::from_str(&item_read_wire).unwrap();
    assert_eq!(item_read.plan, Some(plan));

    let update = AppPlanUpdate {
        expected_revision: 2,
        deadline: Some("2026-12-11T00:00:00Z".to_owned()),
        parts: vec![
            AppPlanPartUpdate {
                item_uuid: "11111111-2222-4333-8444-555555555555".to_owned(),
                required: false,
                prerequisites: vec![],
                missing: Some(false),
                link_token: Some(share.clone()),
                duration_min_days: None,
                duration_max_days: None,
                duration_started_at: None,
            },
            AppPlanPartUpdate {
                item_uuid: "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee".to_owned(),
                required: true,
                prerequisites: vec!["11111111-2222-4333-8444-555555555555".to_owned()],
                missing: None,
                link_token: None,
                duration_min_days: Some(2.0),
                duration_max_days: Some(4.0),
                duration_started_at: Some("2026-12-02T00:00:00Z".to_owned()),
            },
        ],
    };

    let update_wire = serde_json::to_string(&update).unwrap();
    let decoded_update: AppPlanUpdate = serde_json::from_str(&update_wire).unwrap();
    assert_eq!(decoded_update, update);

    let debug_text = format!("{:?}", update.parts[0]);
    assert!(!debug_text.contains(&share));
    assert!(debug_text.contains("<redacted>"));

    // Billing/entitlements AppPlan and AppItemPlan coexist cleanly at crate root.
    let _billing_plan = AppPlan::default();
}

#[test]
fn plan_forecast_json_round_trip() {
    let forecast = AppPlanForecast {
        revision: 2,
        as_of: "2026-12-02T00:00:00Z".to_owned(),
        horizon: "2027-01-01T00:00:00Z".to_owned(),
        model: "plan_monte_carlo".to_owned(),
        required_parts: 2,
        completed_parts: 1,
        canceled_parts: Some(1),
        missing_parts: vec![],
        deadline_probability: Some(0.84),
        median: Some("2026-12-11T12:00:00Z".to_owned()),
        previous_median: Some("2026-12-12T00:00:00Z".to_owned()),
        lower: Some("2026-12-10T00:00:00Z".to_owned()),
        upper: Some("2026-12-13T00:00:00Z".to_owned()),
        horizon_miss_fraction: Some(0.05),
        observed_progress: vec![AppPlanProgressPoint {
            at: "2026-12-01T09:00:00Z".to_owned(),
            completed: 1,
        }],
        projected_progress: vec![AppPlanProgressBand {
            at: "2026-12-11T12:00:00Z".to_owned(),
            lower: 1.0,
            median: 2.0,
            upper: 2.0,
        }],
        parts: vec![
            AppPlanPartForecast {
                item_uuid: "11111111-2222-4333-8444-555555555555".to_owned(),
                required: true,
                critical_path_fraction: 0.0,
                completed_at: Some("2026-12-01T09:00:00Z".to_owned()),
                completion_median: None,
                completion_interval: None,
                horizon_miss_fraction: None,
            },
            AppPlanPartForecast {
                item_uuid: "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee".to_owned(),
                required: true,
                critical_path_fraction: 0.75,
                completed_at: None,
                completion_median: Some("2026-12-11T12:00:00Z".to_owned()),
                completion_interval: Some(AppForecastInterval {
                    confidence: 0.9,
                    lower: "2026-12-10T00:00:00Z".to_owned(),
                    upper: "2026-12-13T00:00:00Z".to_owned(),
                }),
                horizon_miss_fraction: Some(0.02),
            },
        ],
    };

    let wire = serde_json::to_string(&forecast).unwrap();
    let value: serde_json::Value = serde_json::from_str(&wire).unwrap();
    for key in [
        "revision",
        "asOf",
        "horizon",
        "model",
        "requiredParts",
        "completedParts",
        "canceledParts",
        "missingParts",
        "deadlineProbability",
        "median",
        "previousMedian",
        "lower",
        "upper",
        "horizonMissFraction",
        "observedProgress",
        "projectedProgress",
        "parts",
    ] {
        assert!(
            value.get(key).is_some(),
            "missing expected camelCase wire key {key} in {wire}"
        );
    }

    let decoded: AppPlanForecast = serde_json::from_str(&wire).unwrap();
    assert_eq!(decoded, forecast);

    // Null arrays and omitted optional fields decode to empty vecs / None.
    let minimal_wire = r#"{"revision":1,"asOf":"2026-12-02T00:00:00Z","horizon":"2027-01-01T00:00:00Z","model":"plan_monte_carlo","requiredParts":0,"completedParts":0,"missingParts":null,"observedProgress":null,"projectedProgress":null,"parts":null}"#;
    let minimal: AppPlanForecast = serde_json::from_str(minimal_wire).unwrap();
    assert!(minimal.missing_parts.is_empty());
    assert!(minimal.canceled_parts.is_none());
    assert!(minimal.observed_progress.is_empty());
    assert!(minimal.projected_progress.is_empty());
    assert!(minimal.parts.is_empty());
}

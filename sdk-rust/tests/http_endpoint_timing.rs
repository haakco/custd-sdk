mod support;

use custd_sdk::{
    CustdClient, HTTP_ENDPOINT_TIMING_EVENT_TYPE_SLUG, HTTP_ENDPOINT_TIMING_MAX_ROUTE_LENGTH,
    HTTP_ENDPOINT_TIMING_SCHEMA_VERSION, HttpEndpointTimingInput, SiteTrafficSlowPath,
    sanitize_endpoint_timing_route, status_class_from_code,
};
use serde::Deserialize;
use serde_json::Value;
use support::{FakeServer, answer};

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct FixtureInput {
    company_slug: Option<String>,
    environment: Option<String>,
    service: String,
    method: String,
    route: String,
    status_code: Option<u16>,
    status_class: Option<String>,
    duration_ms: i64,
    db_queries: Option<i64>,
    db_duration_ms: Option<i64>,
    slowest_query_ms: Option<i64>,
    occurred_at: Option<String>,
}

impl From<FixtureInput> for HttpEndpointTimingInput {
    fn from(v: FixtureInput) -> Self {
        Self {
            company_slug: v.company_slug,
            environment: v.environment,
            service: v.service,
            method: v.method,
            route: v.route,
            status_code: v.status_code,
            status_class: v.status_class,
            duration_ms: v.duration_ms,
            db_queries: v.db_queries,
            db_duration_ms: v.db_duration_ms,
            slowest_query_ms: v.slowest_query_ms,
            occurred_at: v.occurred_at,
        }
    }
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct FixtureCase {
    input: FixtureInput,
    expected_payload: Value,
}

#[derive(Deserialize)]
struct RouteNormCase {
    raw: String,
    expected: String,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct StatusClassCase {
    status_code: u16,
    expected: String,
}

#[derive(Deserialize)]
struct RejectedCase {
    name: String,
    input: FixtureInput,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct EndpointTimingFixture {
    event_type_slug: String,
    schema_version: String,
    valid: FixtureCase,
    minimal: FixtureCase,
    route_normalization: Vec<RouteNormCase>,
    status_classes: Vec<StatusClassCase>,
    rejected: Vec<RejectedCase>,
}

#[test]
fn endpoint_timing_matches_contract_fixture() {
    let fixture: EndpointTimingFixture = serde_json::from_str(include_str!(
        "../../contract-fixtures/http-endpoint-timing.json"
    ))
    .unwrap();

    for case in [fixture.valid, fixture.minimal] {
        let input: HttpEndpointTimingInput = case.input.into();
        let event = input.build_event().unwrap();
        assert_eq!(event.event_type_slug, fixture.event_type_slug);
        assert_eq!(event.schema_version, fixture.schema_version);
        assert_eq!(
            event.context.device.as_ref().map(|d| d.r#type.as_str()),
            Some("server")
        );
        assert_eq!(event.payload, case.expected_payload);
    }

    for row in fixture.route_normalization {
        assert_eq!(
            sanitize_endpoint_timing_route(&row.raw).unwrap(),
            row.expected
        );
    }

    let bounded = sanitize_endpoint_timing_route(&format!("/{}", "a".repeat(300))).unwrap();
    assert_eq!(
        bounded.chars().count(),
        HTTP_ENDPOINT_TIMING_MAX_ROUTE_LENGTH
    );

    for row in fixture.status_classes {
        assert_eq!(
            status_class_from_code(row.status_code).as_str(),
            row.expected
        );
    }

    for rejected in fixture.rejected {
        let input: HttpEndpointTimingInput = rejected.input.into();
        assert!(
            input.build_event().is_err(),
            "expected rejection for {}",
            rejected.name
        );
    }
}

#[test]
fn client_record_http_endpoint_timing_sends_event_and_acknowledges() {
    let server = FakeServer::start(vec![answer(
        202,
        r#"{"success":true,"eventUuid":"placeholder"}"#,
    )]);
    let client = CustdClient::new(&server.base_url, "test-token");
    let input =
        HttpEndpointTimingInput::new("orders-api", "post", "/api/v1/orders/{id}?q=1", 201, 45)
            .with_company_slug("acme")
            .with_environment("production")
            .with_db_queries(2)
            .with_db_duration_ms(14)
            .with_slowest_query_ms(9);

    let err = client.record_http_endpoint_timing(&input).unwrap_err();
    assert!(err.to_string().contains("receipt") || err.to_string().contains("event"));

    let req = server.next();
    assert_eq!(
        (req.method.as_str(), req.target.as_str()),
        ("POST", "/api/v1/events")
    );
    assert_eq!(req.header("authorization"), Some("Bearer test-token"));
    let body: Value = serde_json::from_str(&req.body).unwrap();
    assert_eq!(body["eventTypeSlug"], HTTP_ENDPOINT_TIMING_EVENT_TYPE_SLUG);
    assert_eq!(body["schemaVersion"], HTTP_ENDPOINT_TIMING_SCHEMA_VERSION);
    assert_eq!(body["labels"]["custd.environment"], "production");
    assert_eq!(body["payload"]["route"], "/api/v1/orders/{id}");
    assert_eq!(body["payload"]["statusClass"], "2xx");
    assert_eq!(body["payload"]["dbQueries"], 2);
}

#[test]
fn slow_path_defaults_omitted_error_count_to_zero() {
    let legacy: SiteTrafficSlowPath = serde_json::from_str(
        r#"{"path":"/legacy","requests":5,"p95Ms":100,"maxMs":200,"days":[{"date":"2026-11-16","requests":5,"p50Ms":50,"p95Ms":100,"p99Ms":150,"maxMs":200}]}"#,
    )
    .unwrap();
    assert_eq!(legacy.error_count, 0);
    assert_eq!(legacy.days[0].error_count, 0);
}

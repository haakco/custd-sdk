//! What calls send beyond a method and path: request bodies, idempotency keys, raw uploads, the
//! mobile error key, and credentials that stay out of debug output.

mod support;

use std::time::Duration;

use custd_sdk::{
    AppDeployCredential, AppHostingDatabaseExportRequest, AppHostingEnvironment,
    CampaignRunScheduleRequest, CleanupPlanCreateRequest, ClientReleaseFileTarget,
    CreateEnvironmentServerCredentialRequest, CustdClient, EnvironmentServerCredential,
    MobileErrorFrame, MobileErrorMode, MobileErrorPlatform, MobileErrorReport,
    NotificationWebhookCreateRequest, OAuthClientCreateRequest, OpenAccountHelpTicketRequest,
    TelemetryLogContextRequest, TelemetryLogFilter, TelemetryTraceFilter, capture_mobile_error,
};
use serde_json::{Value, json};
use support::{FakeServer, Received, answer};

const PAGE: &str = r#"{"count":0,"data":null,"hasMore":false,"source":"postgres_raw"}"#;

fn sent(received: &Received) -> Value {
    serde_json::from_str(&received.body).unwrap()
}

#[test]
fn app_server_credential_create_sends_the_chosen_services() {
    let server = FakeServer::start(vec![answer(
        201,
        r#"{"clientId":"c-1","clientSecret":"sec","app":"billing","environmentId":"env-1","scope":"support.write","scopes":["support.write"],"services":["support"]}"#,
    )]);
    let created = CustdClient::new(&server.base_url, "tok")
        .create_app_server_credential(
            "billing",
            &CreateEnvironmentServerCredentialRequest {
                services: vec!["support".to_owned()],
                allow_support_erase: true,
            },
        )
        .unwrap();
    assert_eq!(created.environment_id.as_deref(), Some("env-1"));
    assert_eq!(created.scopes, ["support.write"]);
    assert_eq!(created.services, ["support"]);

    let request = server.next();
    assert_eq!(request.method, "POST");
    assert_eq!(
        request.target,
        "/api/v1/admin/apps/billing/server-credentials"
    );
    assert_eq!(
        sent(&request),
        json!({"services": ["support"], "allowSupportErase": true})
    );
}

#[test]
fn credential_secrets_stay_out_of_debug_output() {
    let server: EnvironmentServerCredential =
        serde_json::from_str(r#"{"clientId":"c-1","clientSecret":"top-secret","scope":"s"}"#)
            .unwrap();
    let deploy: AppDeployCredential = serde_json::from_str(
        r#"{"app":"a","clientId":"c-1","clientSecret":"top-secret","scope":"s"}"#,
    )
    .unwrap();
    for shown in [format!("{server:?}"), format!("{deploy:?}")] {
        assert!(!shown.contains("top-secret"), "{shown}");
        assert!(shown.contains("c-1"), "{shown}");
    }
}

#[test]
fn client_release_upload_sends_the_raw_bytes() {
    let server = FakeServer::start(vec![answer(
        200,
        r#"{"os":"linux","arch":"amd64","name":"my app","sha256":"ab","size":9}"#,
    )]);
    CustdClient::new(&server.base_url, "tok")
        .upload_auth_project_client_release_file(
            "p-1",
            "e-1",
            "r-1",
            ClientReleaseFileTarget {
                os: "linux",
                arch: "amd64",
                name: "my app",
            },
            b"\x00raw{file}",
        )
        .unwrap();
    let request = server.next();
    assert!(request.target.ends_with("/r-1/files/linux/amd64/my%20app"));
    assert_eq!(
        request.header("content-type"),
        Some("application/octet-stream")
    );
    assert_eq!(request.body, "\0raw{file}");
}

#[test]
fn telemetry_filters_send_only_set_fields_under_the_server_names() {
    let server = FakeServer::start(vec![
        answer(200, PAGE),
        answer(200, PAGE),
        answer(200, PAGE),
    ]);
    let client = CustdClient::new(&server.base_url, "tok");

    let page = client
        .search_telemetry_traces(&TelemetryTraceFilter {
            http_route: Some("/pay".to_owned()),
            min_duration_ms: Some(250),
            errors_only: Some(true),
            ..Default::default()
        })
        .unwrap();
    assert!(page.data.is_empty());
    assert_eq!(
        sent(&server.next()),
        json!({"HTTPRoute": "/pay", "MinDurationMS": 250, "ErrorsOnly": true})
    );

    client
        .search_telemetry_logs(&TelemetryLogFilter {
            trace_id: Some("t-1".to_owned()),
            service_name: Some("api".to_owned()),
            ..Default::default()
        })
        .unwrap();
    assert_eq!(
        sent(&server.next()),
        json!({"TraceID": "t-1", "ServiceName": "api"})
    );

    client
        .get_telemetry_log_context(&TelemetryLogContextRequest {
            anchor: Some("2026-12-20T00:00:00Z".to_owned()),
            window: Some(Duration::from_secs(90)),
            ..Default::default()
        })
        .unwrap();
    assert_eq!(
        sent(&server.next()),
        json!({"Anchor": "2026-12-20T00:00:00Z", "Window": 90_000_000_000_i64})
    );
}

#[test]
fn help_ticket_sends_its_idempotency_key_only_when_given() {
    let opened = r#"{"ticketUuid":"t-1","number":1,"statusSlug":"waiting_on_support","subject":"Help","openedAt":"2026-12-20T00:00:00Z","lastSequence":1}"#;
    let server = FakeServer::start(vec![answer(201, opened), answer(201, opened)]);
    let client = CustdClient::new(&server.base_url, "tok");
    let request = OpenAccountHelpTicketRequest {
        subject: "Help".to_owned(),
        text: "It broke".to_owned(),
        links: vec![],
    };

    client
        .open_account_help_ticket(&request, Some("key-0001"))
        .unwrap();
    let received = server.next();
    assert_eq!(received.header("idempotency-key"), Some("key-0001"));
    assert_eq!(
        sent(&received),
        json!({"subject": "Help", "text": "It broke"})
    );

    client.open_account_help_ticket(&request, None).unwrap();
    assert_eq!(server.next().header("idempotency-key"), None);
}

#[test]
fn mobile_error_uses_the_mobile_key_and_no_bearer_token() {
    let server = FakeServer::start(vec![answer(202, r#"{"eventId":"e-1","accepted":true}"#)]);
    let receipt = capture_mobile_error(
        &server.base_url,
        "site_mk_test",
        &MobileErrorReport {
            event_id: None,
            platform: MobileErrorPlatform::ReactNative,
            exception_type: "TypeError".to_owned(),
            frames: vec![MobileErrorFrame {
                filename: "src/app.js".to_owned(),
                lineno: 4,
                ..Default::default()
            }],
            mode: MobileErrorMode::Unhandled,
            environment: "production".to_owned(),
            release: None,
            correlation_id: None,
            user_key_hash: None,
        },
    )
    .unwrap();
    assert!(receipt.accepted);
    assert_eq!(receipt.event_id, "e-1");

    let request = server.next();
    assert_eq!(request.header("x-custd-mobile-key"), Some("site_mk_test"));
    assert_eq!(request.header("authorization"), None);
    assert_eq!(
        sent(&request),
        json!({
            "platform": "react-native",
            "exceptionType": "TypeError",
            "frames": [{"filename": "src/app.js", "lineno": 4}],
            "mode": "unhandled",
            "environment": "production"
        })
    );
}

#[test]
fn database_export_names_a_backup_only_when_given_one() {
    let export = r#"{"id":"exp-1","status":"pending","format":"pg_dump_custom","restoreTool":"pg_restore","downloadable":false}"#;
    let server = FakeServer::start(vec![answer(202, export), answer(202, export)]);
    let client = CustdClient::new(&server.base_url, "tok");
    let env = AppHostingEnvironment {
        company_slug: "acme".to_owned(),
        project_environment_uuid: "env-1".to_owned(),
    };

    client
        .request_app_hosting_database_export(
            &env,
            &AppHostingDatabaseExportRequest {
                source_id: Some("backup-1".to_owned()),
            },
        )
        .unwrap();
    assert_eq!(sent(&server.next()), json!({"sourceId": "backup-1"}));

    client
        .request_app_hosting_database_export(&env, &AppHostingDatabaseExportRequest::default())
        .unwrap();
    assert_eq!(server.next().body, "");
}

#[test]
fn optional_request_fields_use_the_contract_names_and_stay_out_when_unset() {
    let set = |value: &str| Some(value.to_owned());
    let run = serde_json::to_value(CampaignRunScheduleRequest {
        audience_segment_id: set("seg-1"),
        ..Default::default()
    })
    .unwrap();
    assert_eq!(run["audienceSegmentId"], "seg-1");

    let webhook = serde_json::to_value(NotificationWebhookCreateRequest {
        app_slug: set("billing"),
        environment_id: set("env-1"),
        event_types: vec!["app.deployed".to_owned()],
        ..Default::default()
    })
    .unwrap();
    assert_eq!(webhook["appSlug"], "billing");
    assert_eq!(webhook["environmentId"], "env-1");
    assert_eq!(webhook["eventTypes"], json!(["app.deployed"]));

    let oauth = serde_json::to_value(OAuthClientCreateRequest {
        display_name: set("Nightly export"),
        ..Default::default()
    })
    .unwrap();
    assert_eq!(oauth["displayName"], "Nightly export");

    let plan = serde_json::to_value(CleanupPlanCreateRequest::default()).unwrap();
    for name in [
        "reason",
        "approvedBy",
        "eventTypeSlug",
        "startedAt",
        "endedAt",
    ] {
        assert!(plan.get(name).is_none(), "{name}");
    }
}

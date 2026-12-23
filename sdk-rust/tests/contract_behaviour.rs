//! What calls send beyond a method and path: request bodies, idempotency keys, raw uploads, the
//! mobile error key, and credentials that stay out of debug output.

mod support;

use custd_sdk::{
    AnalyticsQuerySource, AnalyticsResultSource, AppDeployCredential,
    AppHostingDatabaseExportRequest, AppHostingEnvironment, CampaignRunScheduleRequest,
    CleanupPlanCreateRequest, ClientReleaseFileTarget, CreateEnvironmentServerCredentialRequest,
    CustdClient, EnvironmentPolicyUpdateRequest, EnvironmentServerCredential,
    MeasurementPredictionPauseRequest, MeasurementPredictionRunNowRequest, MobileErrorFrame,
    MobileErrorMode, MobileErrorPlatform, MobileErrorReport, NotificationWebhookCreateRequest,
    OAuthClientCreateRequest, OpenAccountHelpTicketRequest, ProducerEnvironmentUpdateRequest,
    SchemaActionEnableRequest, SiteIdentityMode, SiteMailCheck, SiteMailCheckKind,
    SiteMailCheckResult, SiteMailSendersRequest, SiteUpdateRequest, TelemetryIncidentRequest,
    TelemetryLogContextRequest, TelemetryLogFilter, TelemetryTraceFilter,
    UpdateAuthProjectOrganisationRequest, capture_mobile_error,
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
        answer(200, r#"{"anchor":"t-1"}"#),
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
        json!({"httpRoute": "/pay", "minDurationMs": 250, "errorsOnly": true})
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
        json!({"traceId": "t-1", "serviceName": "api"})
    );

    client
        .get_telemetry_log_context(&TelemetryLogContextRequest {
            anchor: Some("2026-12-20T00:00:00Z".to_owned()),
            window: Some(90_000_000_000),
            ..Default::default()
        })
        .unwrap();
    assert_eq!(
        sent(&server.next()),
        json!({"anchor": "2026-12-20T00:00:00Z", "window": 90_000_000_000_i64})
    );

    client
        .get_telemetry_incident_context(&TelemetryIncidentRequest {
            trace_id: Some("t-1".to_owned()),
            issue_uuid: Some("i-1".to_owned()),
            site_uuid: Some("s-1".to_owned()),
            ..Default::default()
        })
        .unwrap();
    assert_eq!(
        sent(&server.next()),
        json!({"traceId": "t-1", "issueUuid": "i-1", "siteUuid": "s-1"})
    );
}

#[test]
fn prediction_actions_accept_an_empty_object_answer() {
    let server = FakeServer::start(vec![
        answer(200, "{}"),
        answer(200, "{}"),
        answer(200, "{}"),
        answer(200, "{}"),
    ]);
    let client = CustdClient::new(&server.base_url, "tok");
    let pause = MeasurementPredictionPauseRequest::default();

    client
        .pause_prediction_definition("d-1", &pause, None)
        .unwrap();
    client
        .resume_prediction_definition("d-1", &pause, None)
        .unwrap();
    client
        .run_prediction_now("d-1", &MeasurementPredictionRunNowRequest::default(), None)
        .unwrap();
    client.activate_prediction_source("s-1", None).unwrap();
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
    let export = r#"{"id":"exp-1","status":"pending","format":"pg_dump_custom","restoreTool":"pg_restore","downloadable":false,"restorable":false}"#;
    let server = FakeServer::start(vec![answer(202, export), answer(202, export)]);
    let client = CustdClient::new(&server.base_url, "tok");
    let env = AppHostingEnvironment {
        company_slug: "acme".to_owned(),
        project_environment_uuid: "env-1".to_owned(),
    };

    client
        .request_app_hosting_database_export(
            &env,
            Some(&AppHostingDatabaseExportRequest {
                source_id: Some("backup-1".to_owned()),
            }),
        )
        .unwrap();
    assert_eq!(sent(&server.next()), json!({"sourceId": "backup-1"}));

    client
        .request_app_hosting_database_export(&env, None)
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

#[test]
fn retention_policy_read_and_delete_send_no_body() {
    let server = FakeServer::start(vec![answer(200, r#"{"policies":[]}"#), answer(204, "")]);
    let client = CustdClient::new(&server.base_url, "tok");

    assert!(
        client
            .get_retention_policy("acme")
            .unwrap()
            .policies
            .is_empty()
    );
    client.delete_retention_policy("acme").unwrap();

    for method in ["GET", "DELETE"] {
        let request = server.next();
        assert_eq!(request.method, method);
        assert_eq!(request.target, "/api/v1/admin/retention/policies/acme");
        assert_eq!(request.body, "");
    }
}

#[test]
fn schema_enable_leaves_out_an_unset_time() {
    let server = FakeServer::start(vec![answer(204, "")]);
    CustdClient::new(&server.base_url, "tok")
        .enable_schema_version(
            "acme",
            "page_view",
            &SchemaActionEnableRequest {
                tenant_slug: "acme".to_owned(),
                event_type_slug: "page_view".to_owned(),
                version: "2".to_owned(),
                enabled_at: None,
            },
        )
        .unwrap();
    assert_eq!(
        sent(&server.next()),
        json!({"tenantSlug": "acme", "eventTypeSlug": "page_view", "version": "2"})
    );
}

#[test]
fn environment_policy_update_always_states_the_setting() {
    let request = EnvironmentPolicyUpdateRequest {
        auto_create_environments: false,
    };
    assert_eq!(
        serde_json::to_value(request).unwrap(),
        json!({"autoCreateEnvironments": false})
    );
    assert!(serde_json::from_str::<EnvironmentPolicyUpdateRequest>("{}").is_err());
}

#[test]
fn analytics_query_offers_only_the_sources_the_server_accepts() {
    for accepted in ["auto", "duckdb"] {
        assert!(serde_json::from_value::<AnalyticsQuerySource>(json!(accepted)).is_ok());
    }
    for retired in ["postgres", "rollup", "materialized"] {
        assert!(serde_json::from_value::<AnalyticsQuerySource>(json!(retired)).is_err());
        assert!(serde_json::from_value::<AnalyticsResultSource>(json!(retired)).is_ok());
    }
}

#[test]
fn an_empty_environment_restriction_is_sent_as_clear() {
    let site = serde_json::to_value(SiteUpdateRequest {
        allowed_environments: vec![],
        allowed_origins: vec![],
        environment: "production".to_owned(),
        identity_mode: SiteIdentityMode::Cookieless,
        ingest_target: None,
    })
    .unwrap();
    assert_eq!(site["allowedEnvironments"], json!([]));

    let producer = |allowed_environments| {
        serde_json::to_value(ProducerEnvironmentUpdateRequest {
            allowed_environments,
            environment: "production".to_owned(),
        })
        .unwrap()
    };
    assert_eq!(producer(Some(vec![]))["allowedEnvironments"], json!([]));
    assert!(producer(None).get("allowedEnvironments").is_none());
}

#[test]
fn organisation_update_always_states_the_mfa_policy() {
    assert_eq!(
        serde_json::to_value(UpdateAuthProjectOrganisationRequest {
            mfa_required: false
        })
        .unwrap(),
        json!({"mfaRequired": false})
    );
    assert!(serde_json::from_str::<UpdateAuthProjectOrganisationRequest>("{}").is_err());
}

#[test]
fn mail_check_tolerates_null_lists_and_keeps_the_last_definite_result() {
    let check: SiteMailCheck = serde_json::from_str(
        r#"{"domainUuid":"d-1","state":"completed","senders":null,"snapshot":{
            "checkedAt":"2026-12-08T09:00:00Z","subjects":[
            {"host":"mx.example.com","checks":null},
            {"host":"mail1.example.com","address":"192.0.2.1","checks":[{"kind":"blocklist-psbl",
             "result":"unknown","detail":"No answer","lastResult":"passed"}]}]}}"#,
    )
    .unwrap();
    assert!(check.senders.is_empty());
    let subjects = check.snapshot.unwrap().subjects;
    assert!(subjects[0].address.is_none() && subjects[0].checks.is_empty());
    let blocklist = &subjects[1].checks[0];
    assert_eq!(blocklist.kind, SiteMailCheckKind::BlocklistPsbl);
    assert_eq!(blocklist.result, SiteMailCheckResult::Unknown);
    assert_eq!(blocklist.last_result, Some(SiteMailCheckResult::Passed));

    let clear = serde_json::to_string(&SiteMailSendersRequest::default()).unwrap();
    assert_eq!(clear, r#"{"senders":[]}"#);
}

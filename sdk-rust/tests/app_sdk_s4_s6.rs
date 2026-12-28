//! End-to-end tests for S4 & S6 Rust SDK features:
//! - OAuth2 client_credentials token minting & caching
//! - CustdClient::from_environment() & CustdClient::from_environment_map(...)
//! - client.app() AppClient façade (files, notifications, realtime, processing, audit, usage,
//!   authority checks, verifier)
//! - custd_sdk::testing::FakeCustd including UnsupportedFakeRoute failure

mod support;

use std::collections::{BTreeMap, HashMap};

use custd_sdk::testing::{FakeCustd, FakeTokenOptions};
use custd_sdk::{
    AppAuditEvent, AppAuditEventBatch, AppAuditOutcome, AppFileDownloadQuery, AppFileGrantRequest,
    AppFileListQuery, AppFileQuotaRequest, AppFileReplaceOptions, AppFileUploadOptions,
    AppNotificationCancelRequest, AppNotificationSendRequest,
    AppNotificationTemplatePreviewRequest, AppPrincipalAuthorityRequest, AppProcessingStatus,
    AppRealtimeChange, AppRealtimeGrantRequest, AppRealtimePublishBatch, AppRealtimeState,
    AppUsageBatch, AppUsageFact, ApplicationAuthorityRequest, AuditEventQuery, BulkImportItem,
    BulkImportOptions, ClientCredentials, CreateAppNotificationTemplateRequest, CustdClient,
    ENV_CUSTD_API_AUDIENCE, ENV_CUSTD_API_URL, ENV_CUSTD_APP_CLIENT_ID,
    ENV_CUSTD_APP_CLIENT_SECRET, ENV_CUSTD_APPLICATION_AUDIENCE,
    ENV_CUSTD_APPLICATION_NATIVE_AUDIENCE, ENV_CUSTD_ENVIRONMENT_ID, ENV_CUSTD_ERROR_WRITE_KEY,
    ENV_CUSTD_ISSUER, ENV_CUSTD_TOKEN_URL, Error,
};
use serde_json::{Value, json};
use support::{FakeServer, answer};

#[test]
fn from_environment_map_lists_every_missing_required_variable() {
    let empty: HashMap<&str, &str> = HashMap::new();
    let err = CustdClient::from_environment_map(&empty).unwrap_err();
    let msg = err.to_string();
    for name in [
        ENV_CUSTD_API_URL,
        ENV_CUSTD_TOKEN_URL,
        ENV_CUSTD_API_AUDIENCE,
        ENV_CUSTD_APP_CLIENT_ID,
        ENV_CUSTD_APP_CLIENT_SECRET,
        ENV_CUSTD_ENVIRONMENT_ID,
    ] {
        assert!(
            msg.contains(name),
            "missing var {name} not listed in: {msg}"
        );
    }

    // Partial map: whitespace-only values count as missing; present ones are NOT listed.
    let partial = HashMap::from([
        (ENV_CUSTD_API_URL, "https://api.custd.test"),
        (ENV_CUSTD_TOKEN_URL, "   "),
        (ENV_CUSTD_API_AUDIENCE, "custd"),
        (ENV_CUSTD_APP_CLIENT_ID, "app-client"),
        (ENV_CUSTD_APP_CLIENT_SECRET, ""),
        (
            ENV_CUSTD_ENVIRONMENT_ID,
            "01950000-0000-7000-8000-000000000001",
        ),
    ]);
    let err = CustdClient::from_environment_map(&partial).unwrap_err();
    let msg = err.to_string();
    assert!(msg.contains(ENV_CUSTD_TOKEN_URL), "{msg}");
    assert!(msg.contains(ENV_CUSTD_APP_CLIENT_SECRET), "{msg}");
    assert!(!msg.contains(ENV_CUSTD_API_URL), "{msg}");
    assert!(!msg.contains(ENV_CUSTD_ENVIRONMENT_ID), "{msg}");
}

#[test]
fn from_environment_map_reads_required_and_optional_vars_and_redacts_secrets() {
    let vars = BTreeMap::from([
        (ENV_CUSTD_API_URL, "https://api.custd.test/"),
        (ENV_CUSTD_TOKEN_URL, "https://login.custd.test/oauth2/token"),
        (ENV_CUSTD_API_AUDIENCE, "custd"),
        (ENV_CUSTD_APP_CLIENT_ID, "srv-client-1"),
        (ENV_CUSTD_APP_CLIENT_SECRET, "super-secret-client-pw"),
        (
            ENV_CUSTD_ENVIRONMENT_ID,
            "01950000-0000-7000-8000-000000000099",
        ),
        (ENV_CUSTD_ISSUER, "https://login.custd.test/"),
        (ENV_CUSTD_APPLICATION_AUDIENCE, "my-app-api"),
        (ENV_CUSTD_APPLICATION_NATIVE_AUDIENCE, "my-app-native"),
        (ENV_CUSTD_ERROR_WRITE_KEY, "err_wk_secret_value"),
    ]);

    let client = CustdClient::from_environment_map(&vars).unwrap();
    assert_eq!(client.base_url(), "https://api.custd.test");
    assert_eq!(
        client.environment_id(),
        Some("01950000-0000-7000-8000-000000000099")
    );
    let env = client.environment().unwrap();
    assert_eq!(env.issuer.as_deref(), Some("https://login.custd.test/"));
    assert_eq!(env.application_audience.as_deref(), Some("my-app-api"));
    assert_eq!(
        env.application_native_audience.as_deref(),
        Some("my-app-native")
    );
    assert_eq!(env.error_write_key.as_deref(), Some("err_wk_secret_value"));

    // Secrets never leak in Debug output.
    let debug = format!("{client:?}");
    assert!(!debug.contains("super-secret-client-pw"));
    assert!(!debug.contains("err_wk_secret_value"));

    // App façade inherits environment_id and builds an offline verifier without network.
    let app = client.app();
    assert_eq!(
        app.environment_id(),
        Some("01950000-0000-7000-8000-000000000099")
    );
    assert!(app.verifier().is_ok());
}

#[test]
fn oauth_client_credentials_mints_and_caches_over_http_and_authority_check_never_mints() {
    let server = FakeServer::start(vec![
        // 1. Online authority check arrives FIRST and must NOT trigger a token mint!
        answer(
            200,
            r#"{"authorized":false,"reason":"authority_withdrawn"}"#,
        ),
        // 2. First normal API call triggers OAuth2 client_credentials token mint.
        answer(
            200,
            r#"{"access_token":"minted-server-jwt","token_type":"Bearer","expires_in":3600}"#,
        ),
        // 3. First API call (processing status) uses minted token.
        answer(
            200,
            r#"{"status":"healthy","environmentId":"demo","workerCount":2}"#,
        ),
        // 4. Second API call reuses cached token without calling token endpoint again.
        answer(
            200,
            r#"{"status":"healthy","environmentId":"demo","workerCount":2}"#,
        ),
    ]);

    let client = CustdClient::with_client_credentials(
        &server.base_url,
        ClientCredentials {
            token_url: format!("{}/oauth2/token", server.base_url),
            client_id: "srv-1".to_owned(),
            client_secret: "secret-1".to_owned(),
            audience: Some("custd".to_owned()),
            scopes: vec!["apps.processing.read".to_owned()],
        },
    )
    .unwrap();

    // Empty application token fails before touching transport.
    assert!(matches!(
        client
            .app()
            .check_application_authority(&ApplicationAuthorityRequest {
                access_token: "  ".to_owned(),
            }),
        Err(Error::InvalidInput(_))
    ));

    // HTTP-200 denial remains a denial and uses ONLY the application access token.
    let decision = client
        .app()
        .check_application_authority(&ApplicationAuthorityRequest {
            access_token: "user-app-token".to_owned(),
        })
        .unwrap();
    assert!(!decision.authorized);
    assert_eq!(decision.reason, "authority_withdrawn");

    // Processing calls through client.app().processing() mint once and reuse cached token.
    let s1: AppProcessingStatus = client.app().processing().get_status("demo").unwrap();
    let s2: AppProcessingStatus = client.app().processing().get_status("demo").unwrap();
    assert_eq!(s1.worker_count, 2);
    assert_eq!(s2.status, "healthy");

    let r1 = server.next();
    assert_eq!(r1.method, "POST");
    assert_eq!(r1.target, "/oauth/authority-check");
    assert_eq!(r1.header("authorization"), Some("Bearer user-app-token"));
    assert_eq!(
        serde_json::from_str::<Value>(&r1.body).unwrap(),
        json!({"accessToken": "user-app-token"})
    );

    let r2 = server.next();
    assert_eq!(r2.method, "POST");
    assert_eq!(r2.target, "/oauth2/token");
    assert!(r2.header("authorization").unwrap().starts_with("Basic "));
    assert!(r2.body.contains("grant_type=client_credentials"));
    assert!(r2.body.contains("audience=custd"));
    assert!(r2.body.contains("scope=apps.processing.read"));

    let r3 = server.next();
    assert_eq!(r3.target, "/api/v1/processing/environments/demo/status");
    assert_eq!(r3.header("authorization"), Some("Bearer minted-server-jwt"));

    let r4 = server.next();
    assert_eq!(r4.target, "/api/v1/processing/environments/demo/status");
    assert_eq!(r4.header("authorization"), Some("Bearer minted-server-jwt"));
}

#[test]
fn authority_check_rejects_malformed_http_200_missing_fields() {
    let server = FakeServer::start(vec![answer(200, r#"{"reason":"authorized"}"#)]);
    let client = CustdClient::new(&server.base_url, "unused");
    let err = client
        .check_application_authority(&ApplicationAuthorityRequest {
            access_token: "app-tok".to_owned(),
        })
        .unwrap_err();
    assert!(matches!(err, Error::InvalidResponse(_)), "{err}");
    let _ = server.next();
}

#[test]
fn fake_custd_covers_auth_files_notifications_realtime_audit_usage_and_unsupported_routes() {
    let fake = FakeCustd::new();
    let client = fake.client();
    let app = client.app();
    assert_eq!(
        app.environment_id(),
        Some("01950000-0000-7000-8000-000000000001")
    );

    // 1. Signed-in people & roles: mint real RS256 token -> verify offline via app.verifier().
    let org_id = "01950000-0000-7000-8000-000000000201";
    let user_id = "01950000-0000-7000-8000-000000000101";
    let token = fake.mint_token(&FakeTokenOptions {
        subject: user_id.to_owned(),
        organisation_id: org_id.to_owned(),
        role: "admin".to_owned(),
        permissions: vec!["files:write".to_owned(), "audit:read".to_owned()],
        ..FakeTokenOptions::default()
    });
    assert!(fake.jwks_json().contains("\"kty\":\"RSA\""));

    let verifier = app.verifier().unwrap();
    let principal = verifier.verify(&token).unwrap();
    assert_eq!(principal.subject, user_id);
    assert_eq!(principal.organisation_id, org_id);
    assert!(principal.has_permission("files:write"));

    // Online authority check: active -> withdrawn.
    let ok_auth = app
        .check_application_authority(&ApplicationAuthorityRequest {
            access_token: token.clone(),
        })
        .unwrap();
    assert!(ok_auth.authorized);
    fake.withdraw_token(&token, "session_revoked");
    let denied_auth = app
        .check_application_authority(&ApplicationAuthorityRequest {
            access_token: token,
        })
        .unwrap();
    assert!(!denied_auth.authorized);
    assert_eq!(denied_auth.reason, "session_revoked");

    // Principal authority check (environment-keyed).
    let p_ok = app
        .check_environment_principal_authority(&AppPrincipalAuthorityRequest {
            organisation_id: org_id.to_owned(),
            principal_id: user_id.to_owned(),
        })
        .unwrap();
    assert!(p_ok.authorized);
    fake.set_principal_authority(org_id, user_id, false, "membership_removed");
    let p_denied = app
        .check_environment_principal_authority(&AppPrincipalAuthorityRequest {
            organisation_id: org_id.to_owned(),
            principal_id: user_id.to_owned(),
        })
        .unwrap();
    assert!(!p_denied.authorized);
    assert_eq!(p_denied.reason, "membership_removed");

    // 2. Files: upload, replace, list, grant + download, bulk import, usage, quota, export, delete.
    let files = app.files();
    let uploaded = files
        .upload(
            org_id,
            b"hello world",
            &AppFileUploadOptions {
                profile: Some("document"),
                filename: Some("hello.txt"),
                declared_content_type: Some("text/plain"),
                idempotency_key: Some("idem-1"),
                content_sha256: None,
            },
        )
        .unwrap();
    assert_eq!(uploaded.byte_size, 11);
    assert_eq!(fake.files(org_id).len(), 1);

    let replaced = files
        .replace_content(
            org_id,
            &uploaded.file_id,
            b"updated bytes!",
            &AppFileReplaceOptions {
                filename: Some("hello-v2.txt"),
                declared_content_type: Some("text/plain"),
                content_sha256: None,
            },
        )
        .unwrap();
    assert_eq!(replaced.byte_size, 14);
    assert_eq!(files.get(org_id, &uploaded.file_id).unwrap().byte_size, 14);

    let grant = files
        .create_download_grant(
            org_id,
            &uploaded.file_id,
            &AppFileGrantRequest {
                disposition: "attachment".to_owned(),
                ttl_seconds: 300,
            },
        )
        .unwrap();
    let downloaded = files
        .download(&grant.grant_token, &AppFileDownloadQuery::default())
        .unwrap();
    assert_eq!(downloaded.bytes, b"updated bytes!");
    assert_eq!(downloaded.content_type, "text/plain");

    let bulk = files
        .bulk_import(
            org_id,
            &[
                BulkImportItem {
                    idempotency_key: "idem-1".to_owned(),
                    bytes: b"duplicate".to_vec(),
                    profile: Some("document".to_owned()),
                    filename: Some("dup.txt".to_owned()),
                    declared_content_type: Some("text/plain".to_owned()),
                    content_sha256: None,
                },
                BulkImportItem {
                    idempotency_key: "idem-2".to_owned(),
                    bytes: b"second".to_vec(),
                    profile: Some("document".to_owned()),
                    filename: Some("two.txt".to_owned()),
                    declared_content_type: Some("text/plain".to_owned()),
                    content_sha256: None,
                },
            ],
            &BulkImportOptions::default(),
        )
        .unwrap();
    assert_eq!(bulk.skipped.len(), 1);
    assert_eq!(bulk.uploaded.len(), 1);
    assert!(bulk.failed.is_empty());

    let listed = files.list(org_id, &AppFileListQuery::default()).unwrap();
    assert_eq!(listed.total, 2);

    let quota = files
        .set_quota(
            org_id,
            &AppFileQuotaRequest {
                max_bytes: 500_000,
                max_files: 50,
            },
        )
        .unwrap();
    assert_eq!(quota.max_bytes, 500_000);
    assert_eq!(files.get_usage(org_id).unwrap().file_count, 2);
    assert!(!files.export_organisation(org_id).unwrap().bytes.is_empty());
    files.delete(org_id, &uploaded.file_id).unwrap();
    assert_eq!(
        files
            .list(org_id, &AppFileListQuery::default())
            .unwrap()
            .total,
        1
    );

    // 3. Sent notifications: templates, preview, send, status, cancel.
    let notifications = app.notifications();
    let tpl = notifications
        .create_template(
            "demo-app",
            &CreateAppNotificationTemplateRequest {
                template_key: "welcome".to_owned(),
                channel: "email".to_owned(),
                body_template: "Hello {{name}}!".to_owned(),
                declared_variables: vec!["name".to_owned()],
                html_template: None,
                subject_template: Some("Welcome".to_owned()),
            },
        )
        .unwrap();
    assert_eq!(tpl.version, 1);
    assert_eq!(
        notifications
            .list_templates("demo-app")
            .unwrap()
            .templates
            .len(),
        1
    );
    let preview = notifications
        .preview_template_by_key(
            "demo-app",
            "welcome",
            &AppNotificationTemplatePreviewRequest {
                variables: Some(BTreeMap::from([("name".to_owned(), json!("Ada"))])),
                ..AppNotificationTemplatePreviewRequest::default()
            },
        )
        .unwrap();
    assert_eq!(preview.text, "Hello Ada!");

    let sent = notifications
        .send(
            "demo-app",
            &AppNotificationSendRequest {
                template_key: "welcome".to_owned(),
                source_key: "welcome:user-1".to_owned(),
                recipient_email: Some("ada@example.test".to_owned()),
                ..AppNotificationSendRequest::default()
            },
        )
        .unwrap();
    assert_eq!(sent.state, "queued");
    assert_eq!(fake.sent_notifications().len(), 1);

    let status = notifications
        .get_status("demo-app", "welcome:user-1")
        .unwrap();
    assert_eq!(status.state, "queued");
    assert_eq!(
        notifications
            .list_captured_messages("demo-app", None, None, None, None)
            .unwrap()
            .messages
            .len(),
        1
    );
    let cancelled = notifications
        .cancel(
            "demo-app",
            &AppNotificationCancelRequest {
                source_key: "welcome:user-1".to_owned(),
            },
        )
        .unwrap();
    assert_eq!(cancelled.state, "cancelled");

    // 4. Live updates (realtime): idle -> publish -> live + grant.
    let realtime = app.realtime();
    assert_eq!(
        realtime.get_status("demo-app").unwrap().state,
        AppRealtimeState::Idle
    );
    let published = realtime
        .publish_changes(
            "demo-app",
            &AppRealtimePublishBatch {
                changes: vec![AppRealtimeChange {
                    channel: "org.1.docs".to_owned(),
                    revision: 42,
                }],
            },
        )
        .unwrap();
    assert_eq!(published.accepted, 1);
    assert_eq!(
        realtime.get_status("demo-app").unwrap().state,
        AppRealtimeState::Live
    );
    assert_eq!(fake.published_realtime_changes().len(), 1);
    let rt_grant = realtime
        .create_grant(
            "demo-app",
            &AppRealtimeGrantRequest {
                channels: vec!["org.1.docs".to_owned()],
                ttl_seconds: 180,
            },
        )
        .unwrap();
    assert!(!rt_grant.token.is_empty());

    // 5. Audit & Usage: record + idempotent duplicate replay + reads.
    let audit = app.audit();
    let audit_batch = AppAuditEventBatch {
        events: vec![AppAuditEvent {
            event_id: "evt-1".to_owned(),
            action: "document.read".to_owned(),
            resource_type: "document".to_owned(),
            outcome: AppAuditOutcome::Success,
            occurred_at: "2026-12-25T12:00:00Z".to_owned(),
            resource_id: Some("doc-9".to_owned()),
            actor_subject: None,
            changed_fields: vec![],
            organisation_id: None,
        }],
    };
    let w1 = audit.record_environment_events(&audit_batch).unwrap();
    assert_eq!((w1.recorded, w1.duplicates), (1, 0));
    let w2 = audit.record_environment_events(&audit_batch).unwrap();
    assert_eq!((w2.recorded, w2.duplicates), (0, 1));
    assert_eq!(fake.recorded_audit_events().len(), 1);
    let listed_audit = audit
        .list_events(&AuditEventQuery::default(), None)
        .unwrap();
    assert_eq!(listed_audit.events.len(), 1);
    assert_eq!(listed_audit.events[0].action, "app.document.read");

    let usage = app.usage();
    let usage_batch = AppUsageBatch {
        facts: vec![AppUsageFact {
            sequence: 1,
            meter: "pages_rendered".to_owned(),
            unit: "count".to_owned(),
            quantity: 7,
            occurred_at: "2026-12-25T12:00:00Z".to_owned(),
        }],
    };
    let u1 = usage.record_environment(&usage_batch).unwrap();
    assert_eq!((u1.recorded, u1.duplicates), (1, 0));
    let u2 = usage.record_environment(&usage_batch).unwrap();
    assert_eq!((u2.recorded, u2.duplicates), (0, 1));
    assert_eq!(fake.recorded_usage_facts().len(), 1);
    let usage_resp = usage
        .get_current_tenant(Some("pages_rendered"), None, None, None, None)
        .unwrap();
    assert_eq!(usage_resp.totals.len(), 1);
    assert_eq!(usage_resp.totals[0].quantity, 7);

    // 6. Unsupported route fails clearly with UnsupportedFakeRoute naming method + path.
    let err = client.get_machine_access(None).unwrap_err();
    let Error::UnsupportedFakeRoute(route) = err else {
        panic!("expected UnsupportedFakeRoute, got {err:?}");
    };
    assert_eq!(route.method, "GET");
    assert_eq!(route.path, "/api/v1/admin/machine-access");
    assert!(route.to_string().contains("GET"));
    assert!(route.to_string().contains("/api/v1/admin/machine-access"));
}

#[test]
fn a_fake_download_names_the_file_as_custd_does() {
    let fixture: serde_json::Value = serde_json::from_str(include_str!(
        "../../contract-fixtures/file-download-disposition.json"
    ))
    .unwrap();
    let files = FakeCustd::new().client().app().files();
    for case in fixture["cases"].as_array().unwrap() {
        let uploaded = files
            .upload(
                "org-1",
                b"%PDF-1.7",
                &AppFileUploadOptions {
                    filename: case["filename"].as_str(),
                    ..AppFileUploadOptions::default()
                },
            )
            .unwrap();
        let grant = files
            .create_download_grant(
                "org-1",
                &uploaded.file_id,
                &AppFileGrantRequest {
                    disposition: "attachment".to_owned(),
                    ttl_seconds: 300,
                },
            )
            .unwrap();
        let downloaded = files
            .download(&grant.grant_token, &AppFileDownloadQuery::default())
            .unwrap();
        assert_eq!(
            downloaded.content_disposition.as_deref(),
            case["header"].as_str()
        );
    }
}

//! Replays contract-fixtures/app-notifications.json and verifies /v1/app-notifications/{slug}/*
//! hits the server root (never /api/v1/v1/...).

mod support;

use custd_sdk::{
    AppNotificationCancelRequest, AppNotificationSendRequest,
    AppNotificationTemplatePreviewRequest, CreateAppNotificationTemplateRequest, CustdClient,
    SigningSecretResponse, UpsertAppSMSProviderRequest,
};
use serde_json::{Value, json};
use support::{Answer, FakeServer, answer};

fn fixture(key: &str) -> String {
    let contents = include_str!("../../contract-fixtures/app-notifications.json");
    serde_json::from_str::<Value>(contents).unwrap()[key].to_string()
}

fn start(answers: Vec<Answer>) -> (FakeServer, CustdClient) {
    let server = FakeServer::start(answers);
    let client = CustdClient::new(&server.base_url, "app-server-token");
    (server, client)
}

#[test]
fn app_notifications_routes_hit_server_root_and_decode_fixtures() {
    let sms_with_token = json!({
        "id": "01950000-0000-7000-8000-000000000602",
        "projectId": "01950000-0000-7000-8000-000000000020",
        "environmentId": "01950000-0000-7000-8000-000000000030",
        "providerSlug": "bulksms",
        "secretId": "01950000-0000-7000-8000-000000000601",
        "apiBaseUrl": "https://api.bulksms.com",
        "senderId": "Meridian",
        "callbackToken": "secret-cb-token",
        "rateLimitPerMinute": 60,
        "dailyCap": 1000,
        "enabled": true,
        "createdAt": "2026-12-18T12:00:00Z",
        "updatedAt": "2026-12-18T12:00:00Z"
    });
    let (server, client) = start(vec![
        answer(201, &fixture("template")),
        answer(200, &fixture("listTemplatesResponse")),
        answer(200, &fixture("template")),
        answer(200, &fixture("template")),
        answer(200, &fixture("previewResponse")),
        answer(200, &fixture("previewResponse")),
        answer(200, &fixture("smsProviderView")),
        answer(200, &sms_with_token.to_string()),
        answer(202, &fixture("sendResult")),
        answer(200, &fixture("cancelResult")),
        answer(200, &fixture("deliveryStatus")),
    ]);

    let create_req: CreateAppNotificationTemplateRequest =
        serde_json::from_str(&fixture("createTemplateRequest")).unwrap();
    let tpl = client
        .create_app_notification_template("meridian", &create_req)
        .unwrap();
    assert_eq!(tpl.template_key, "appointment_reminder");

    assert!(
        client
            .list_app_notification_templates("meridian")
            .unwrap()
            .templates
            .is_empty()
    );

    assert_eq!(
        client
            .get_app_notification_template("meridian", "appointment_reminder", Some(1))
            .unwrap()
            .version,
        1
    );
    assert_eq!(
        client
            .get_app_notification_template_version("meridian", "appointment_reminder", 1)
            .unwrap()
            .version,
        1
    );

    let preview_req: AppNotificationTemplatePreviewRequest =
        serde_json::from_str(&fixture("previewRequest")).unwrap();
    let rendered = client
        .preview_app_notification_template("meridian", &preview_req)
        .unwrap();
    assert_eq!(rendered.subject.as_deref(), Some("Reminder: Checkup"));
    assert_eq!(
        client
            .preview_app_notification_template_by_key(
                "meridian",
                "appointment_reminder",
                &preview_req
            )
            .unwrap()
            .text,
        "Your appointment is at 09:00."
    );

    let provider = client.get_app_sms_provider("meridian").unwrap();
    assert_eq!(provider.provider_slug, "bulksms");

    let upsert_req: UpsertAppSMSProviderRequest =
        serde_json::from_str(&fixture("upsertSMSProviderRequest")).unwrap();
    let upserted = client
        .upsert_app_sms_provider("meridian", &upsert_req)
        .unwrap();
    assert_eq!(upserted.callback_token.as_deref(), Some("secret-cb-token"));
    let dbg = format!("{upserted:?}");
    assert!(!dbg.contains("secret-cb-token"));
    assert!(dbg.contains("<redacted>"));

    let send_req: AppNotificationSendRequest =
        serde_json::from_str(&fixture("sendRequest")).unwrap();
    assert_eq!(
        client
            .send_app_notification("meridian", &send_req)
            .unwrap()
            .state,
        "scheduled"
    );

    let cancel_req: AppNotificationCancelRequest =
        serde_json::from_str(&fixture("cancelRequest")).unwrap();
    assert_eq!(
        client
            .cancel_app_notification("meridian", &cancel_req)
            .unwrap()
            .state,
        "cancelled"
    );

    assert_eq!(
        client
            .get_app_notification_status("meridian", "appt-123-24h")
            .unwrap()
            .state,
        "scheduled"
    );

    let expected = [
        ("POST", "/v1/notifications/environments/meridian/templates"),
        ("GET", "/v1/notifications/environments/meridian/templates"),
        (
            "GET",
            "/v1/notifications/environments/meridian/templates/appointment_reminder?version=1",
        ),
        (
            "GET",
            "/v1/notifications/environments/meridian/templates/appointment_reminder/versions/1",
        ),
        ("POST", "/v1/notifications/environments/meridian/preview"),
        (
            "POST",
            "/v1/notifications/environments/meridian/templates/appointment_reminder/preview",
        ),
        (
            "GET",
            "/v1/notifications/environments/meridian/sms-provider",
        ),
        (
            "PUT",
            "/v1/notifications/environments/meridian/sms-provider",
        ),
        ("POST", "/v1/notifications/environments/meridian/send"),
        ("POST", "/v1/notifications/environments/meridian/cancel"),
        (
            "GET",
            "/v1/notifications/environments/meridian/deliveries/appt-123-24h",
        ),
    ];
    for (method, target) in expected {
        let req = server.next();
        assert_eq!(req.method, method);
        assert_eq!(req.target, target);
        assert_eq!(req.header("authorization"), Some("Bearer app-server-token"));
        assert!(!req.target.starts_with("/api/v1/"));
        if method == "GET" {
            assert!(req.body.is_empty());
        }
    }
}

#[test]
fn signing_secret_response_deserializes_previous_fields_and_redacts_debug() {
    let single: SigningSecretResponse =
        serde_json::from_str(r#"{"signingSecret":"jobsec_only"}"#).unwrap();
    assert_eq!(single.signing_secret, "jobsec_only");
    assert_eq!(single.previous_signing_secret, None);
    assert_eq!(single.previous_signing_secret_expires_at, None);
    let single_json = serde_json::to_string(&single).unwrap();
    assert_eq!(single_json, r#"{"signingSecret":"jobsec_only"}"#);

    let dual: SigningSecretResponse = serde_json::from_str(
        r#"{"signingSecret":"jobsec_new","previousSigningSecret":"jobsec_old","previousSigningSecretExpiresAt":"2026-12-29T12:00:00Z"}"#,
    )
    .unwrap();
    assert_eq!(dual.signing_secret, "jobsec_new");
    assert_eq!(dual.previous_signing_secret.as_deref(), Some("jobsec_old"));
    assert_eq!(
        dual.previous_signing_secret_expires_at.as_deref(),
        Some("2026-12-29T12:00:00Z")
    );
    let dbg = format!("{dual:?}");
    assert!(!dbg.contains("jobsec_new"));
    assert!(!dbg.contains("jobsec_old"));
    assert_eq!(dbg.matches("<redacted>").count(), 2, "got: {dbg}");
    assert!(dbg.contains("2026-12-29T12:00:00Z"));
}

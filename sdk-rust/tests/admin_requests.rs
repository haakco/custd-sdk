//! Request details the surface rows do not see: headers and raw bodies.

use crate::support::{Answer, FakeServer, answer};
use custd_sdk::{
    AuditEventExport, AuditEventQuery, AuditEventsFormat, AuthDirectoryAction,
    AuthDomainBindingStatus, AuthProjectBrandMode, AuthProjectBrandPalette,
    AuthProjectDesiredState, AuthProjectDirectoryRequest, CampaignDraftSource,
    CampaignSignupFormRequest, CustdClient, EmailRelayView, Error, ImageFile,
    OAUTH_PURPOSE_TELEMETRY, OAuthClientCreateRequest, OAuthClientRolesRequest,
    OffboardingDownload, OffboardingRequestBody, PreviewOwnedCampaignEmailDraftRequest,
    PreviewOwnedCampaignEmailRevisionRequest, PublishOwnedCampaignEmailRevisionRequest,
    SiteAIConsentAction, SiteAIConsentRequest, SiteAIOwnerHandoffResponse, SiteMonitorDestination,
    SubjectExportScope, TelemetryCoverage, TelemetryRoute, TelemetryRuntimeHealthLookup,
    get_private_uptime_work, read_auth_domain_monitoring_inventory, read_shared_site_report,
    redeem_site_ai_owner_handoff,
};
use serde_json::json;

#[test]
fn owned_campaign_revision_publication_sends_typed_fields() {
    let revision_id = "a".repeat(64);
    let response = json!({
        "artifactJson": r#"{"subject":"Hello"}"#,
        "publishedAt": "2026-12-02T10:00:00Z",
        "revision": revision_id,
    })
    .to_string();
    let server = FakeServer::start(vec![answer(200, &response)]);
    let client = CustdClient::new(&server.base_url, "t");

    let revision = client
        .publish_owned_campaign_email_revision(
            "agency store/001",
            &PublishOwnedCampaignEmailRevisionRequest {
                artifact_json: r#"{"subject":"Hello"}"#.to_owned(),
                owner_subject: "actor-123".to_owned(),
                revision: revision_id.clone(),
            },
        )
        .expect("revision published");

    let received = server.next();
    assert_eq!(received.method, "POST");
    assert_eq!(
        received.target,
        "/api/v1/data-spaces/agency%20store%2F001/campaign-email-revisions"
    );
    assert_eq!(
        serde_json::from_str::<serde_json::Value>(&received.body).unwrap(),
        json!({
            "artifactJson": r#"{"subject":"Hello"}"#,
            "ownerSubject": "actor-123",
            "revision": revision_id,
        })
    );
    assert_eq!(revision.revision, revision_id);
}

#[test]
fn campaign_signup_form_get_and_set_use_typed_tenant_routes() {
    let server = FakeServer::start(vec![
        answer(
            200,
            r#"{"enabled":true,"url":"https://custd.example/signup?t=token"}"#,
        ),
        answer(200, r#"{"enabled":false}"#),
    ]);
    let client = CustdClient::new(&server.base_url, "tenant-admin");

    let form = client
        .get_campaign_signup_form("agency store/001")
        .expect("signup form read");
    assert!(form.enabled);
    assert_eq!(
        form.url.as_deref(),
        Some("https://custd.example/signup?t=token")
    );

    let disabled = client
        .set_campaign_signup_form(
            "agency store/001",
            &CampaignSignupFormRequest { enabled: false },
        )
        .expect("signup form disabled");
    assert!(!disabled.enabled);
    assert_eq!(disabled.url, None);

    let get = server.next();
    assert_eq!(get.method, "GET");
    assert_eq!(
        get.target,
        "/api/v1/campaign-email/signup-forms/agency%20store%2F001"
    );
    assert_eq!(get.header("authorization"), Some("Bearer tenant-admin"));
    assert!(get.body.is_empty());

    let put = server.next();
    assert_eq!(put.method, "PUT");
    assert_eq!(put.target, get.target);
    assert_eq!(put.header("authorization"), Some("Bearer tenant-admin"));
    assert_eq!(
        serde_json::from_str::<serde_json::Value>(&put.body).unwrap(),
        json!({"enabled": false})
    );
}

#[test]
fn owned_campaign_revision_preview_sends_scoped_actor_and_slots() {
    let revision_id = "a".repeat(64);
    let response = json!({
        "companyUuid": "company-123",
        "companySlug": "agency-store-001",
        "html": "<p>Hello Ada</p>",
        "subject": "Hello Ada",
        "text": "Hello Ada",
    })
    .to_string();
    let server = FakeServer::start(vec![answer(200, &response)]);
    let client = CustdClient::new(&server.base_url, "t");

    let result = client
        .preview_owned_campaign_email_revision(
            "agency store/001",
            &revision_id,
            &PreviewOwnedCampaignEmailRevisionRequest {
                owner_subject: "actor-123".to_owned(),
                slots: [("name".to_owned(), "Ada".to_owned())].into(),
            },
        )
        .expect("revision previewed");

    let received = server.next();
    assert_eq!(received.method, "POST");
    assert_eq!(
        received.target,
        format!(
            "/api/v1/data-spaces/agency%20store%2F001/campaign-email-revisions/{revision_id}/preview"
        )
    );
    assert_eq!(
        serde_json::from_str::<serde_json::Value>(&received.body).unwrap(),
        json!({"ownerSubject": "actor-123", "slots": {"name": "Ada"}})
    );
    assert_eq!(result.company_slug, "agency-store-001");
}

#[test]
fn owned_campaign_draft_preview_sends_typed_source_and_values() {
    let revision_id = "a".repeat(64);
    let response = json!({
        "preview": {
            "html": "<p>Hello Ada</p>",
            "subject": "Hello Ada",
            "text": "Hello Ada",
        },
        "publication": {
            "artifactJson": r#"{"subject":"Hello Ada"}"#,
            "revision": revision_id,
        },
    })
    .to_string();
    let server = FakeServer::start(vec![answer(200, &response)]);
    let client = CustdClient::new(&server.base_url, "t");

    let result = client
        .preview_owned_campaign_email_draft(
            "agency store/001",
            &PreviewOwnedCampaignEmailDraftRequest {
                owner_subject: "actor-123".to_owned(),
                source: CampaignDraftSource {
                    source_format: "mjml".to_owned(),
                    markup: "<mjml></mjml>".to_owned(),
                    subject: "Hello {{name}}".to_owned(),
                    preview_text: "Preview".to_owned(),
                    text: "Hello {{name}}".to_owned(),
                    variables: [("name".to_owned(), "string".to_owned())].into(),
                },
                values: [("name".to_owned(), "Ada".to_owned())].into(),
            },
        )
        .expect("draft previewed");

    let received = server.next();
    assert_eq!(received.method, "POST");
    assert_eq!(
        received.target,
        "/api/v1/data-spaces/agency%20store%2F001/campaign-email-drafts/preview"
    );
    assert_eq!(
        serde_json::from_str::<serde_json::Value>(&received.body).unwrap(),
        json!({
            "ownerSubject": "actor-123",
            "source": {
                "sourceFormat": "mjml",
                "markup": "<mjml></mjml>",
                "subject": "Hello {{name}}",
                "previewText": "Preview",
                "text": "Hello {{name}}",
                "variables": {"name": "string"},
            },
            "values": {"name": "Ada"},
        })
    );
    assert_eq!(result.preview.subject, "Hello Ada");
    assert_eq!(result.publication.revision, revision_id);
}

#[test]
fn idempotent_writes_send_the_idempotency_key() {
    let server = FakeServer::start(vec![answer(204, "")]);
    let client = CustdClient::new(&server.base_url, "t");
    let request = AuthProjectDirectoryRequest {
        expected_revision: 3,
        pool_id: "pool-1".to_owned(),
    };

    drop(client.act_on_auth_directory(
        "p-1",
        "e-1",
        AuthDirectoryAction::Pause,
        &request,
        "key-0001",
    ));

    let received = server.next();
    assert_eq!(received.method, "POST");
    assert_eq!(
        received.target,
        "/api/v1/admin/auth-projects/p-1/environments/e-1/directories/pause"
    );
    assert_eq!(received.header("idempotency-key"), Some("key-0001"));
    assert_eq!(received.header("authorization"), Some("Bearer t"));
}

#[test]
fn an_offboarding_request_sends_its_idempotency_key() {
    let server = FakeServer::start(vec![answer(
        202,
        r#"{"requestUuid":"r-1","requestedAt":"2026-12-12T00:00:00Z","state":"requested"}"#,
    )]);
    let client = CustdClient::new(&server.base_url, "t");
    let request = OffboardingRequestBody {
        confirmation: "acme".to_owned(),
    };

    drop(client.request_offboarding(&request, Some("key-0002")));

    let received = server.next();
    assert_eq!(received.target, "/api/v1/admin/offboarding");
    assert_eq!(received.header("idempotency-key"), Some("key-0002"));
}

#[test]
fn images_travel_as_raw_bytes_and_a_multipart_logo() {
    let photo = r#"{"fields":[],"managedPhoto":true,"phoneNumberVerified":false}"#;
    let server = FakeServer::start(vec![
        Answer {
            status: 200,
            headers: vec![("Content-Type", "image/webp")],
            body: "webp".to_owned(),
        },
        answer(200, photo),
        answer(204, ""),
    ]);
    let client = CustdClient::new(&server.base_url, "app-token");
    let png = ImageFile {
        content_type: "image/png".to_owned(),
        bytes: b"png".to_vec(),
    };

    let read = client.get_current_app_profile_photo().unwrap();
    let profile = client.update_current_app_profile_photo(&png).unwrap();
    drop(client.set_auth_project_brand_logo("p-1", "e-1", &png));

    assert_eq!(
        (read.content_type.as_str(), read.bytes.as_slice()),
        ("image/webp", b"webp".as_slice())
    );
    assert_eq!(profile.managed_photo, Some(true));
    server.next();
    let put = server.next();
    assert_eq!(
        (put.header("content-type"), put.body.as_str()),
        (Some("image/png"), "png")
    );
    assert_eq!(put.header("authorization"), Some("Bearer app-token"));
    let logo = server.next();
    let content_type = logo.header("content-type").unwrap();
    let boundary = content_type
        .strip_prefix("multipart/form-data; boundary=")
        .unwrap();
    assert!(logo.body.starts_with(&format!("--{boundary}\r\n")));
    assert!(
        logo.body
            .contains("name=\"logo\"; filename=\"logo\"\r\nContent-Type: image/png\r\n\r\npng\r\n")
    );
    assert!(logo.body.ends_with(&format!("\r\n--{boundary}--\r\n")));
}

#[test]
fn public_routes_send_no_bearer_and_the_monitoring_key() {
    let server = FakeServer::start(vec![
        answer(
            200,
            r#"{"hosts":["a.example"],"retiredHosts":null,"pausedHosts":["b.example"]}"#,
        ),
        answer(204, ""),
    ]);

    let inventory = read_auth_domain_monitoring_inventory(&server.base_url, "k-1").unwrap();
    drop(read_shared_site_report(&server.base_url, "t-1"));

    assert_eq!(inventory.hosts, vec!["a.example"]);
    assert!(inventory.retired_hosts.is_empty());
    assert_eq!(inventory.paused_hosts, vec!["b.example"]);
    let monitoring = server.next();
    assert_eq!(
        monitoring.header("x-custd-auth-domain-monitoring-key"),
        Some("k-1")
    );
    assert_eq!(monitoring.header("authorization"), None);
    assert_eq!(server.next().header("authorization"), None);
}

#[test]
fn offboarding_downloads_stream_to_the_writer_checked_against_their_checksum_header() {
    let archive = |checksum: &'static str| Answer {
        status: 200,
        headers: vec![
            ("Content-Type", "application/zip"),
            ("X-Checksum-SHA256", checksum),
            ("X-Request-Id", "req-1"),
        ],
        body: "archive".to_owned(),
    };
    let good = "0eb3e36bfb24dcd9bb1d1bece1531216b59539a8fde17ee80224af0653c92aa3";
    let server = FakeServer::start(vec![
        archive(good),
        archive("0000000000000000000000000000000000000000000000000000000000000000"),
        answer(200, "archive"),
        answer(404, r#"{"title":"Not Found","status":404}"#),
    ]);
    let client = CustdClient::new(&server.base_url, "t");

    let mut written = Vec::new();
    let download = client.download_offboarding("r-1", &mut written).unwrap();
    assert_eq!(written, b"archive");
    assert_eq!(
        download,
        OffboardingDownload {
            content_type: "application/zip".to_owned(),
            request_id: Some("req-1".to_owned()),
            checksum_sha256: good.to_owned(),
            byte_size: 7,
        }
    );
    for refused in [
        "checksum mismatch",
        "checksum header is invalid",
        "HTTP 404",
    ] {
        let mut sink = Vec::new();
        let error = client
            .download_offboarding("r-1", &mut sink)
            .unwrap_err()
            .to_string();
        assert!(error.contains(refused), "{error}");
        if refused != "checksum mismatch" {
            assert!(sink.is_empty(), "{refused} wrote {sink:?}");
        }
    }
}

#[test]
fn subject_export_downloads_stream_the_verified_bundle_for_one_scope() {
    let server = FakeServer::start(vec![Answer {
        status: 200,
        headers: vec![(
            "X-Checksum-SHA256",
            "0eb3e36bfb24dcd9bb1d1bece1531216b59539a8fde17ee80224af0653c92aa3",
        )],
        body: "archive".to_owned(),
    }]);
    let client = CustdClient::new(&server.base_url, "t");

    let mut written = Vec::new();
    let download = client
        .download_subject_export(
            "r-1",
            SubjectExportScope::Access,
            Some("acme"),
            &mut written,
        )
        .unwrap();

    assert_eq!(written, b"archive");
    assert_eq!(download.byte_size, 7);
    assert_eq!(
        server.next().target,
        "/api/v1/admin/subject-exports/r-1/download?scope=access&companySlug=acme"
    );
}

#[test]
fn audit_exports_stream_to_the_writer_with_their_metadata_and_realm_filter() {
    let server = FakeServer::start(vec![Answer {
        status: 200,
        headers: vec![("Content-Type", "text/csv"), ("X-Request-Id", "req-2")],
        body: "recordType,eventId\n".to_owned(),
    }]);
    let client = CustdClient::new(&server.base_url, "t");
    let query = AuditEventQuery {
        environment_id: Some("env-1".to_owned()),
        changes_only: Some(true),
        ..AuditEventQuery::default()
    };

    let mut written = Vec::new();
    let export = client
        .export_audit_events(&query, AuditEventsFormat::Csv, None, &mut written)
        .unwrap();

    assert_eq!(written, b"recordType,eventId\n");
    assert_eq!(
        export,
        AuditEventExport {
            content_type: "text/csv".to_owned(),
            request_id: Some("req-2".to_owned()),
        }
    );
    assert_eq!(
        server.next().target,
        "/api/v1/admin/audit/events/export?environmentId=env-1&changesOnly=true&format=csv"
    );
}

#[test]
fn a_realm_apply_sends_only_the_fields_it_sets_and_empty_values_clear() {
    let status: AuthProjectDesiredState = serde_json::from_str(
        r##"{"audiences":[],"brandAccent":"#112233","brandMode":"white_label","brandPalette":"dark","brandSupportUrl":"https://canvas.example/help","brandPrivacyUrl":"https://canvas.example/privacy","accountReturnUrl":"https://canvas.example/mine","accountReturnLabel":"Canvas","displayName":"","displayNameSource":"application","identityMode":"isolated","loginPaused":true,"profileFields":[],"registrationPolicy":"invite_only","signInMethods":["password"]}"##,
    )
    .unwrap();
    assert_eq!(
        (status.login_paused, status.sign_in_methods.as_deref()),
        (Some(true), Some(["password".to_owned()].as_slice()))
    );

    assert_eq!(status.brand_mode, Some(AuthProjectBrandMode::WhiteLabel));
    assert_eq!(status.brand_palette, Some(AuthProjectBrandPalette::Dark));
    assert_eq!(
        status.brand_support_url.as_deref(),
        Some("https://canvas.example/help")
    );
    assert_eq!(
        status.brand_privacy_url.as_deref(),
        Some("https://canvas.example/privacy")
    );

    assert_eq!(
        status.account_return_url.as_deref(),
        Some("https://canvas.example/mine")
    );
    assert_eq!(status.account_return_label.as_deref(), Some("Canvas"));

    let keep = AuthProjectDesiredState {
        brand_accent: None,
        brand_mode: None,
        brand_palette: None,
        brand_support_url: None,
        brand_privacy_url: None,
        account_return_url: None,
        account_return_label: None,
        login_paused: None,
        sign_in_methods: None,
        profile_fields: None,
        ..status.clone()
    };
    let sent = serde_json::to_value(&keep).unwrap();
    for field in [
        "brandAccent",
        "brandMode",
        "brandPalette",
        "brandSupportUrl",
        "brandPrivacyUrl",
        "accountReturnUrl",
        "accountReturnLabel",
        "loginPaused",
        "signInMethods",
        "profileFields",
    ] {
        assert!(sent.get(field).is_none(), "{field} was sent: {sent}");
    }

    let clear = AuthProjectDesiredState {
        brand_accent: Some(String::new()),
        brand_mode: Some(AuthProjectBrandMode::Shared),
        brand_palette: Some(AuthProjectBrandPalette::Default),
        brand_support_url: Some(String::new()),
        brand_privacy_url: Some(String::new()),
        account_return_url: Some(String::new()),
        account_return_label: Some(String::new()),
        login_paused: Some(false),
        sign_in_methods: Some(Vec::new()),
        profile_fields: Some(Vec::new()),
        ..status
    };
    let sent = serde_json::to_value(&clear).unwrap();
    assert_eq!(sent["brandMode"], "shared");
    assert_eq!(sent["brandPalette"], "default");
    assert_eq!(sent["brandSupportUrl"], "");
    assert_eq!(sent["brandPrivacyUrl"], "");
    assert_eq!(sent["accountReturnUrl"], "");
    assert_eq!(sent["accountReturnLabel"], "");
    assert_eq!(
        [
            &sent["brandAccent"],
            &sent["loginPaused"],
            &sent["signInMethods"],
            &sent["profileFields"]
        ],
        [&json!(""), &json!(false), &json!([]), &json!([])]
    );
}

#[test]
fn an_email_relay_view_without_a_tenant_relay_decodes_the_null_relay() {
    let view: EmailRelayView = serde_json::from_str(
        r#"{"relay":null,"effective":{"fromAddress":"a@custd.dev","fromDisplayName":"Custd","hasCredential":true,"relay":"custd"}}"#,
    )
    .unwrap();
    assert_eq!(view.relay, None);
    assert_eq!(serde_json::to_value(&view).unwrap()["relay"], json!(null));
}

#[test]
fn a_prepared_data_query_sends_the_callers_document_verbatim() {
    let server = FakeServer::start(vec![answer(204, "")]);
    let client = CustdClient::new(&server.base_url, "t");
    let document = json!({"template": "x", "metrics": ["m"], "futureOption": {"k": 1}});

    drop(client.query_prepared_data_output("o-1", &document));

    let sent: serde_json::Value = serde_json::from_str(&server.next().body).unwrap();
    assert_eq!(sent, document);
}

#[test]
fn an_ai_owner_session_sends_its_cookie_and_binding_never_a_bearer() {
    let settings = r#"{"tenantSlug":"acme","sessionBinding":"b-1","settings":{"aiMode":"off","aiProvider":"deepseek","keys":[],"monthlyCapUsdMicros":0}}"#;
    let server = FakeServer::start(vec![
        Answer {
            status: 303,
            headers: vec![(
                "Set-Cookie",
                "__Host-custd-site-ai-owner=h-1; Path=/; HttpOnly",
            )],
            body: String::new(),
        },
        answer(200, settings),
        answer(
            200,
            r#"{"aiMode":"off","aiProvider":"deepseek","keys":[],"monthlyCapUsdMicros":0}"#,
        ),
        answer(
            200,
            r#"{"aiMode":"off","aiProvider":"deepseek","keys":[],"monthlyCapUsdMicros":0}"#,
        ),
    ]);
    let handoff = SiteAIOwnerHandoffResponse {
        code: "c 1".to_owned(),
        redeem_url: format!("{}/api/v1/site-ai-owner/redeem", server.base_url),
    };

    let mut session = redeem_site_ai_owner_handoff(&handoff, "https://hub.example").unwrap();
    let consent = SiteAIConsentRequest {
        action: SiteAIConsentAction::Grant,
        terms_version: None,
    };
    session.set_consent(&consent).unwrap();
    session.remove_key("k-1").unwrap();

    let redeem = server.next();
    assert_eq!(
        (redeem.header("origin"), redeem.body.as_str()),
        (Some("https://hub.example"), "code=c%201")
    );
    let read = server.next();
    assert_eq!(
        read.header("cookie"),
        Some("__Host-custd-site-ai-owner=h-1")
    );
    let write = server.next();
    assert_eq!(
        (
            write.method.as_str(),
            write.header("x-custd-site-ai-session")
        ),
        ("PUT", Some("b-1"))
    );
    assert_eq!(write.header("origin"), Some(server.base_url.as_str()));
    // A write with no body still proves the session's origin and binding.
    let remove = server.next();
    assert_eq!(
        (
            remove.method.as_str(),
            remove.target.as_str(),
            remove.header("origin"),
            remove.header("x-custd-site-ai-session"),
            remove.body.as_str(),
        ),
        (
            "DELETE",
            "/api/v1/site-ai-owner/keys/k-1",
            Some(server.base_url.as_str()),
            Some("b-1"),
            "",
        )
    );
    for request in [&redeem, &read, &write, &remove] {
        assert_eq!(request.header("authorization"), None);
    }
}

#[test]
fn a_site_monitor_sends_only_its_write_token_to_its_report_path() {
    let server = FakeServer::start(vec![answer(200, "{}")]);
    let destination = |report_path: &str| SiteMonitorDestination {
        base_url: server.base_url.clone(),
        report_path: report_path.to_owned(),
        write_token: "w".repeat(64),
    };

    get_private_uptime_work(&destination("/api/v1/site-private-uptime-reports/acme/m-1")).unwrap();
    let refused = get_private_uptime_work(&destination("/api/v1/admin/tenants"));

    let received = server.next();
    assert_eq!(
        received.header("authorization").map(str::to_owned),
        Some(format!("Bearer {}", "w".repeat(64)))
    );
    assert!(refused.is_err());
}

#[test]
fn app_hosting_removal_names_the_environment_and_reads_the_receipt() {
    let status = r#"{"state":"removing","declaredRevision":1,"appliedRevision":1,"attempts":0,"deployPending":false,"removalRequested":true,"running":false,"removal":{"reference":"ref-1","dataRecoverableUntil":"2027-01-01T00:00:00Z"}}"#;
    let server = FakeServer::start(vec![answer(202, status)]);
    let client = CustdClient::new(&server.base_url, "t");
    let env = custd_sdk::AppHostingEnvironment {
        company_slug: "acme".into(),
        project_environment_uuid: "env-1".into(),
    };

    assert!(client.remove_app_hosting(&env, " ").is_err());
    let removed = client
        .remove_app_hosting(&env, "env-1")
        .expect("removal accepted");

    let received = server.next();
    assert_eq!(received.method, "DELETE");
    assert_eq!(
        received.target,
        "/api/v1/app-hosting/companies/acme/environments/env-1?confirm=env-1"
    );
    let receipt = removed.removal.expect("receipt");
    assert_eq!(receipt.reference, "ref-1");
    assert_eq!(
        receipt.data_recoverable_until.as_deref(),
        Some("2027-01-01T00:00:00Z")
    );
}

#[test]
fn oauth_client_roles_are_sent_on_create_and_set_roles() {
    let record = r#"{"clientId":"acme-reader","companySlug":"acme","profile":"","scopes":null,"roles":["tenant_analyst"],"permissions":["events.read"]}"#;
    let server = FakeServer::start(vec![
        answer(201, record),
        answer(200, record),
        answer(200, record),
    ]);
    let client = CustdClient::new(&server.base_url, "t");
    let roles = vec!["tenant_analyst".to_owned()];
    let permissions = vec!["events.read".to_owned()];

    client
        .create_oauth_client(
            &OAuthClientCreateRequest {
                client_id: "acme-reader".to_owned(),
                company_slug: "acme".to_owned(),
                roles: roles.clone(),
                permissions: permissions.clone(),
                ..Default::default()
            },
            "key-0001",
        )
        .expect("client created");
    let created = serde_json::from_str::<serde_json::Value>(&server.next().body).unwrap();
    assert_eq!(created["roles"], json!(["tenant_analyst"]));
    assert_eq!(created["permissions"], json!(["events.read"]));

    let updated = client
        .set_oauth_client_roles(
            "acme-reader",
            &OAuthClientRolesRequest {
                roles: roles.clone(),
                permissions: permissions.clone(),
                capabilities: None,
            },
        )
        .expect("roles set");
    let received = server.next();
    assert_eq!(received.method, "PUT");
    assert_eq!(
        received.target,
        "/api/v1/admin/oauth-clients/acme-reader/roles"
    );
    assert_eq!(
        serde_json::from_str::<serde_json::Value>(&received.body).unwrap(),
        json!({"roles": ["tenant_analyst"], "permissions": ["events.read"]})
    );
    assert_eq!(updated.roles, roles);
    assert_eq!(updated.permissions, permissions);

    client
        .set_oauth_client_roles(
            "acme-reader",
            &OAuthClientRolesRequest {
                roles,
                capabilities: Some(Vec::new()),
                ..Default::default()
            },
        )
        .expect("capabilities cleared");
    assert_eq!(
        serde_json::from_str::<serde_json::Value>(&server.next().body).unwrap(),
        json!({"roles": ["tenant_analyst"], "capabilities": []})
    );
}

#[test]
fn app_hosting_log_history_database_restore_and_schedules() {
    let server = FakeServer::start(vec![
        answer(
            200,
            r#"{"start":"2026-12-08T10:00:00Z","end":"2026-12-08T11:00:00Z","entries":[],"excludedEntries":2,"readable":true,"truncated":false}"#,
        ),
        answer(
            201,
            r#"{"id":"res-1","status":"queued","phase":"pending","isOpen":true,"holdsWriters":false}"#,
        ),
        answer(204, ""),
    ]);
    let client = CustdClient::new(&server.base_url, "t");
    let env = custd_sdk::AppHostingEnvironment {
        company_slug: "acme".into(),
        project_environment_uuid: "env-1".into(),
    };

    let history = client
        .app_hosting_log_history(
            &env,
            &custd_sdk::AppHostingLogHistoryQuery {
                start: Some("2026-12-08T10:00:00Z".into()),
                end: Some("2026-12-08T11:00:00Z".into()),
                limit: Some(50),
            },
        )
        .expect("log history");
    assert!(history.readable);
    assert_eq!(history.excluded_entries, 2);
    let log_req = server.next();
    assert_eq!(log_req.method, "GET");
    assert_eq!(
        log_req.target,
        "/api/v1/app-hosting/companies/acme/environments/env-1/log-history?start=2026-12-08T10%3A00%3A00Z&end=2026-12-08T11%3A00%3A00Z&limit=50"
    );

    assert!(
        client
            .request_app_hosting_database_restore(
                &env,
                &custd_sdk::AppHostingDatabaseRestoreRequest {
                    export_id: " ".into(),
                    confirm: true,
                },
            )
            .is_err()
    );
    let restore = client
        .request_app_hosting_database_restore(
            &env,
            &custd_sdk::AppHostingDatabaseRestoreRequest {
                export_id: "exp-1".into(),
                confirm: true,
            },
        )
        .expect("restore");
    assert_eq!(restore.id, "res-1");
    let restore_req = server.next();
    assert_eq!(restore_req.method, "POST");
    assert_eq!(
        serde_json::from_str::<serde_json::Value>(&restore_req.body).unwrap(),
        json!({"exportId": "exp-1", "confirm": true})
    );

    assert!(client.pause_app_hosting_schedule(&env, " ").is_err());
    client
        .pause_app_hosting_schedule(&env, "cleanup")
        .expect("paused");
    let pause_req = server.next();
    assert_eq!(pause_req.method, "POST");
    assert_eq!(
        pause_req.target,
        "/api/v1/app-hosting/companies/acme/environments/env-1/schedules/cleanup/pause"
    );
}

#[test]
fn app_hosting_bucket_versioning_and_object_recovery() {
    let page_body = json!({
        "versions": [{
            "key": "uploads/a.pdf",
            "versionId": "v1",
            "isLatest": true,
            "isDeleteMarker": false,
            "size": 42,
            "lastModified": "2026-12-17T06:00:00Z",
            "etag": "\"abc\""
        }],
        "nextKeyMarker": "uploads/a.pdf",
        "nextVersionIdMarker": "v1",
        "truncated": true
    })
    .to_string();
    let restore_body = json!({
        "key": "uploads/a.pdf",
        "sourceVersionId": "v1",
        "restoredVersionId": "v2",
        "etag": "\"abc\"",
        "restoredAt": "2026-12-17T06:05:00Z"
    })
    .to_string();
    let resources_body = json!({
        "databases": [],
        "buckets": [{
            "name": "b1",
            "status": "ready",
            "capacityBytes": 1073741824,
            "usageStale": false,
            "versioning": {
                "mode": "enabled",
                "noncurrentRetentionDays": 30,
                "state": "applied",
                "appliedMode": "enabled",
                "appliedRetentionDays": 30,
                "appliedAt": "2026-12-17T06:00:00Z"
            }
        }]
    })
    .to_string();
    let server = FakeServer::start(vec![
        answer(200, &page_body),
        answer(200, &restore_body),
        answer(200, &resources_body),
    ]);
    let client = CustdClient::new(&server.base_url, "t");
    let env = custd_sdk::AppHostingEnvironment {
        company_slug: "acme".into(),
        project_environment_uuid: "env-1".into(),
    };

    assert!(
        client
            .list_app_hosting_bucket_versions(
                &env,
                &custd_sdk::AppHostingBucketVersionQuery {
                    limit: Some(-1),
                    ..Default::default()
                },
            )
            .is_err()
    );
    let page = client
        .list_app_hosting_bucket_versions(
            &env,
            &custd_sdk::AppHostingBucketVersionQuery {
                prefix: Some("uploads/".into()),
                key_marker: Some("uploads/a".into()),
                version_id_marker: Some("v0".into()),
                limit: Some(25),
            },
        )
        .expect("list bucket versions");
    assert!(page.truncated);
    assert_eq!(page.versions[0].version_id, "v1");
    let list_req = server.next();
    assert_eq!(list_req.method, "GET");
    assert_eq!(
        list_req.target,
        "/api/v1/app-hosting/companies/acme/environments/env-1/bucket/versions?prefix=uploads%2F&keyMarker=uploads%2Fa&versionIdMarker=v0&limit=25"
    );

    assert!(
        client
            .restore_app_hosting_bucket_object(
                &env,
                &custd_sdk::AppHostingBucketObjectRestoreRequest {
                    key: " ".into(),
                    version_id: "v1".into(),
                    confirm: true,
                },
            )
            .is_err()
    );
    assert!(
        client
            .restore_app_hosting_bucket_object(
                &env,
                &custd_sdk::AppHostingBucketObjectRestoreRequest {
                    key: "uploads/a.pdf".into(),
                    version_id: " ".into(),
                    confirm: true,
                },
            )
            .is_err()
    );
    let restored = client
        .restore_app_hosting_bucket_object(
            &env,
            &custd_sdk::AppHostingBucketObjectRestoreRequest {
                key: "uploads/a.pdf".into(),
                version_id: "v1".into(),
                confirm: true,
            },
        )
        .expect("restore bucket object");
    assert_eq!(restored.restored_version_id.as_deref(), Some("v2"));
    let restore_req = server.next();
    assert_eq!(restore_req.method, "POST");
    assert_eq!(
        serde_json::from_str::<serde_json::Value>(&restore_req.body).unwrap(),
        json!({"key": "uploads/a.pdf", "versionId": "v1", "confirm": true})
    );

    let resources = client.app_hosting_resources(&env).expect("resources");
    assert_eq!(
        resources.buckets[0]
            .versioning
            .as_ref()
            .map(|v| v.state.as_str()),
        Some("applied")
    );

    let bucket = custd_sdk::AppHostingBucket {
        package_gib: 10,
        versioning: Some("enabled".into()),
        noncurrent_retention_days: Some(30),
    };
    assert_eq!(
        serde_json::to_value(&bucket).unwrap(),
        json!({"packageGib": 10, "versioning": "enabled", "noncurrentRetentionDays": 30})
    );
}

#[test]
fn bind_auth_project_domain_sends_host_only() {
    let response = json!({
        "environmentId": "environment-1",
        "host": "auth.example.com",
        "issuer": "https://auth.example.com/",
        "status": "pending",
        "lifecycle": "unclaimed",
        "intentRevision": 1,
        "images": {
            "expected": {},
            "running": {},
            "convergence": "converged",
            "source": "release-default"
        },
        "dnsTarget": "edge.custd.com",
        "createdAt": "2026-11-19T09:00:00Z"
    })
    .to_string();
    let server = FakeServer::start(vec![answer(200, &response)]);
    let client = CustdClient::new(&server.base_url, "admin-token");

    let binding = client
        .bind_auth_project_domain(
            "project-1",
            "environment-1",
            &custd_sdk::AuthDomainBindRequest {
                host: "auth.example.com".to_owned(),
            },
        )
        .expect("domain bound");

    let received = server.next();
    assert_eq!(received.method, "PUT");
    assert_eq!(
        received.target,
        "/api/v1/admin/auth-projects/project-1/environments/environment-1/domain"
    );
    assert_eq!(
        serde_json::from_str::<serde_json::Value>(&received.body).unwrap(),
        json!({"host": "auth.example.com"})
    );
    assert_eq!(binding.dns_target.as_deref(), Some("edge.custd.com"));
}

#[test]
fn auth_domain_binding_decodes_dns_removed() {
    let binding: custd_sdk::AuthDomainBinding = serde_json::from_value(json!({
        "environmentId": "environment-1",
        "host": "auth.example.com",
        "issuer": "https://auth.example.com/",
        "status": "dns-removed",
        "lifecycle": "paused",
        "intentRevision": 2,
        "images": {"expected": {}, "running": {}, "convergence": "not-running", "source": "release-default"},
        "createdAt": "2026-11-19T09:00:00Z"
    }))
    .expect("binding decodes");

    assert_eq!(binding.status, AuthDomainBindingStatus::DnsRemoved);
    assert_eq!(binding.status.as_str(), "dns-removed");
}

/// A value a newer Custd adds must not fail the whole binding: a client released before it still reads
/// the host and the rest, and sees the value as unknown.
#[test]
fn auth_domain_binding_decodes_values_a_newer_custd_adds() {
    let binding: custd_sdk::AuthDomainBinding = serde_json::from_value(json!({
        "environmentId": "environment-1",
        "host": "auth.example.com",
        "issuer": "https://auth.example.com/",
        "status": "added-later",
        "lifecycle": "added-later",
        "intentRevision": 2,
        "images": {"expected": {}, "running": {}, "convergence": "added-later", "source": "added-later"},
        "createdAt": "2026-11-19T09:00:00Z"
    }))
    .expect("binding decodes");

    assert_eq!(binding.host, "auth.example.com");
    assert_eq!(binding.status, AuthDomainBindingStatus::Unknown);
    assert_eq!(binding.status.as_str(), "unknown");
    assert_eq!(
        binding.lifecycle,
        custd_sdk::AuthDomainBindingLifecycle::Unknown
    );
    assert_eq!(
        binding.images.convergence,
        custd_sdk::AuthDomainImagesConvergence::Unknown
    );
    assert_eq!(
        binding.images.source,
        custd_sdk::AuthDomainImagesSource::Unknown
    );
}

#[test]
fn mint_auth_project_domain_sends_label() {
    let response = json!({
        "environmentId": "environment-1",
        "host": "acme-app.auth.custd.com",
        "issuer": "https://acme-app.auth.custd.com/",
        "status": "pending",
        "lifecycle": "unclaimed",
        "intentRevision": 1,
        "images": {
            "expected": {},
            "running": {},
            "convergence": "converged",
            "source": "release-default"
        },
        "createdAt": "2026-11-19T09:00:00Z"
    })
    .to_string();
    let server = FakeServer::start(vec![answer(200, &response)]);
    let client = CustdClient::new(&server.base_url, "admin-token");

    let binding = client
        .mint_auth_project_domain(
            "project-1",
            "environment-1",
            &custd_sdk::AuthDomainMintRequest {
                label: "acme-app".to_owned(),
            },
        )
        .expect("domain minted");

    let received = server.next();
    assert_eq!(received.method, "POST");
    assert_eq!(
        received.target,
        "/api/v1/admin/auth-projects/project-1/environments/environment-1/domain/mint"
    );
    assert_eq!(
        serde_json::from_str::<serde_json::Value>(&received.body).unwrap(),
        json!({"label": "acme-app"})
    );
    assert_eq!(binding.host, "acme-app.auth.custd.com");
}

#[test]
fn site_domains_list_without_a_site_reads_every_site() {
    let mut fixture: serde_json::Value =
        serde_json::from_str(include_str!("../../contract-fixtures/site-insights.json")).unwrap();
    fixture["domain"]["watch"] = json!("website");
    fixture["domain"]["addressKind"] = json!("canonical");
    let mut other = fixture["domain"].clone();
    other["siteUuid"] = json!("0198a3b2-0000-7000-8000-0000000000ff");
    let response = json!({"domains": [fixture["domain"], other]}).to_string();
    let server = FakeServer::start(vec![answer(200, &response)]);
    let client = CustdClient::new(&server.base_url, "t");

    let listed = client
        .list_site_domains(None, None)
        .expect("every site's domains");

    let received = server.next();
    assert_eq!(received.method, "GET");
    assert_eq!(received.target, "/api/v1/site-domains");
    let sites: Vec<_> = listed
        .domains
        .iter()
        .map(|d| d.site_uuid.as_str())
        .collect();
    assert_eq!(
        sites,
        [
            fixture["domain"]["siteUuid"].as_str().unwrap(),
            "0198a3b2-0000-7000-8000-0000000000ff"
        ]
    );
}

#[test]
fn calls_with_two_ids_put_each_in_its_own_place() {
    let server = FakeServer::start((0..6).map(|_| answer(500, "{}")).collect());
    let client = CustdClient::new(&server.base_url, "t");

    drop(client.acknowledge_site_incident("i-1", "d-1", None));
    drop(client.restore_site_finding("f-1", "d-1", None));
    drop(client.rotate_site_heartbeat("h-1", "d-1", None));
    drop(client.delete_site_heartbeat("h-1", "d-1", None));
    drop(client.rotate_private_uptime("m-1", "d-1", None));
    drop(client.delete_private_uptime("m-1", "d-1", None));

    let sent: Vec<_> = (0..6).map(|_| server.next().target).collect();
    let site = "/api/v1/site-domains/d-1";
    assert_eq!(
        sent,
        [
            format!("{site}/incidents/i-1/acknowledgment"),
            format!("{site}/finding-dismissals/f-1"),
            format!("{site}/heartbeats/h-1/credential"),
            format!("{site}/heartbeats/h-1"),
            format!("{site}/private-uptime/m-1/credential"),
            format!("{site}/private-uptime/m-1"),
        ]
    );
}

#[test]
fn a_path_value_that_would_address_another_route_is_refused_before_sending() {
    let client = CustdClient::new("http://127.0.0.1:9", "t");
    for value in ["", " ", ".", ".."] {
        let refused = client.get_site_domain(value, None);
        assert!(matches!(refused, Err(Error::InvalidInput(_))), "{value:?}");
    }
}

#[test]
fn the_owning_user_goes_only_to_the_calls_that_read_it() {
    let server = FakeServer::start(vec![
        answer(200, r#"{"apps":[]}"#),
        answer(200, "{}"),
        answer(200, r#"{"eventTypes":[]}"#),
    ]);
    let client = CustdClient::new(&server.base_url, "t").with_owning_user("u-1");
    let logo = ImageFile {
        content_type: "image/png".to_owned(),
        bytes: vec![1],
    };

    drop(client.list_apps(None));
    drop(client.set_auth_project_brand_logo("p-1", "e-1", &logo));
    drop(client.list_event_types(None));

    for sent in [Some("u-1"), Some("u-1"), None] {
        assert_eq!(server.next().header("x-custd-owning-user-uuid"), sent);
    }
}

#[test]
fn app_hosting_usage_keeps_a_missing_reading_apart_from_zero() {
    let body = json!({
        "source": "hosted_app", "range": "7d", "start": "2026-12-18T10:00:00Z",
        "end": "2026-12-25T10:00:00Z", "stepSeconds": 600, "parts": null, "events": null,
        "total": {
            "key": "total", "label": "Total", "kind": "total", "state": "partial",
            "current": {"time": "2026-12-25T10:00:00Z", "cpuCores": 0}, "limits": {},
        },
    });
    let server = FakeServer::start(vec![answer(200, &body.to_string())]);
    let env = custd_sdk::AppHostingEnvironment {
        company_slug: "acme".into(),
        project_environment_uuid: "env-1".into(),
    };
    let report = CustdClient::new(&server.base_url, "t")
        .app_hosting_usage(&env, Some(custd_sdk::ResourceUsageRange::Week))
        .unwrap();
    assert_eq!(report.total.current.cpu_cores, Some(0.0));
    assert_eq!(report.total.current.memory_bytes, None);
    assert!(report.parts.is_empty() && report.events.is_empty());
}

#[test]
fn a_metric_query_sends_its_filters_and_a_missing_peak_is_apart_from_zero() {
    let series = json!({
        "data": {
            "metric": "system.cpu.time", "kind": "counter", "aggregate": "rate",
            "start": "2026-12-25T09:00:00Z", "end": "2026-12-25T10:00:00Z", "stepSeconds": 60,
            "omittedLines": 3,
            "lines": [{"labels": {"state": "user"}, "series": 4,
                "points": [{"time": "2026-12-25T09:00:00Z", "value": 0}]}],
        },
        "count": 1, "hasMore": true, "source": "postgres_raw",
    });
    let server = FakeServer::start(vec![answer(200, &series.to_string())]);
    let answered = CustdClient::new(&server.base_url, "t")
        .query_telemetry_metric(&custd_sdk::TelemetryMetricQuery {
            metric: "system.cpu.time".into(),
            filters: vec![custd_sdk::TelemetryMetricLabelMatch {
                label: "host.name".into(),
                value: Some("web-1".into()),
                ..Default::default()
            }],
            group_by: vec!["state".into()],
            ..Default::default()
        })
        .unwrap();
    assert_eq!(answered.data.lines[0].labels["state"], "user");
    assert_eq!(
        serde_json::from_str::<serde_json::Value>(&server.next().body).unwrap(),
        json!({"metric": "system.cpu.time", "groupBy": ["state"],
            "filters": [{"label": "host.name", "value": "web-1"}]})
    );

    let peaks: custd_sdk::ResourceUsagePeaks =
        serde_json::from_value(json!({"cpuCores": 0})).unwrap();
    assert_eq!((peaks.cpu_cores, peaks.memory_bytes), (Some(0.0), None));
}

#[test]
fn runtime_health_looks_up_many_routes_at_once() {
    let server = FakeServer::start(vec![answer(
        200,
        r#"{"routes":[
            {"serviceName":"api","method":"GET","route":"/cases","telemetryCoverage":"slow_only",
             "serverErrors":0,"slowRequests":3,
             "slowSql":[{"shape":"SELECT ?","count":2,"maxMs":900,"meanMs":700}]},
            {"serviceName":"api","route":"/new","telemetryCoverage":"uninstrumented",
             "serverErrors":0,"slowRequests":0}]}"#,
    )]);
    let route = |method: Option<&str>, route: &str| TelemetryRoute {
        route: route.to_owned(),
        method: method.map(str::to_owned),
    };

    let health = CustdClient::new(&server.base_url, "t")
        .get_telemetry_runtime_health(&TelemetryRuntimeHealthLookup {
            routes: vec![route(Some("GET"), "/cases"), route(None, "/new")],
            service_name: None,
            window_hours: Some(48),
        })
        .unwrap();

    let sent: serde_json::Value = serde_json::from_str(&server.next().body).unwrap();
    assert_eq!(
        sent,
        json!({"routes":[{"method":"GET","route":"/cases"},{"route":"/new"}],"windowHours":48})
    );
    let [slow, unknown] = &health.routes[..] else {
        panic!("expected two routes");
    };
    assert_eq!(slow.telemetry_coverage, TelemetryCoverage::SlowOnly);
    assert_eq!((slow.error_rate, slow.slow_sql[0].max_ms), (None, 900));
    assert_eq!(
        unknown.telemetry_coverage,
        TelemetryCoverage::Uninstrumented
    );
}

#[test]
fn an_incident_lists_route_health_and_the_code_of_a_span() {
    let example: serde_json::Value = serde_json::from_str(include_str!(
        "../../contract-fixtures/api/examples/getTelemetryIncidentContext.json"
    ))
    .unwrap();
    let incident: custd_sdk::TelemetryIncidentContext =
        serde_json::from_value(example["maximal"].clone()).unwrap();
    assert_eq!(incident.health[0].server_errors, 1);
    let span = &incident.trace.unwrap().spans[0];
    assert_eq!(span.code_path.as_deref(), Some("example"));
    assert_eq!(span.code_function.as_deref(), Some("example"));
    assert_eq!(span.code_line, Some(1));
}

#[test]
fn a_trace_search_can_name_one_site() {
    let server = FakeServer::start(vec![answer(
        200,
        r#"{"data":[],"count":0,"hasMore":false,"source":"postgres_raw"}"#,
    )]);
    CustdClient::new(&server.base_url, "t")
        .search_telemetry_traces(&custd_sdk::TelemetryTraceFilter {
            site_uuid: Some("site-1".to_owned()),
            ..Default::default()
        })
        .unwrap();
    let sent: serde_json::Value = serde_json::from_str(&server.next().body).unwrap();
    assert_eq!(sent, json!({"siteUuid": "site-1"}));
}

#[test]
fn a_telemetry_credential_sends_only_its_purpose_and_site() {
    let server = FakeServer::start(vec![answer(201, "{}")]);
    // What the server answers is not this test's question.
    let _ = CustdClient::new(&server.base_url, "t").create_oauth_client(
        &OAuthClientCreateRequest {
            client_id: "shop-telemetry".to_owned(),
            company_slug: "acme".to_owned(),
            purpose_profile: Some(OAUTH_PURPOSE_TELEMETRY.to_owned()),
            site_uuid: Some("site-1".to_owned()),
            ..Default::default()
        },
        "key-0001",
    );
    let sent: serde_json::Value = serde_json::from_str(&server.next().body).unwrap();
    assert_eq!(sent["purposeProfile"], "telemetry");
    assert_eq!(sent["siteUuid"], "site-1");
}

#[test]
fn dashboards_share_token_is_redacted_and_sent_in_header_and_stage4_telemetry_fields_round_trip() {
    let created = custd_sdk::CreatedDashboardShare {
        share: custd_sdk::DashboardShare {
            uuid: "share-1".into(),
            dashboard_uuid: "dash-1".into(),
            label: "Status".into(),
            token_prefix: "dsh_abc".into(),
            ..Default::default()
        },
        token: "dsh_super_secret_token".into(),
    };
    let debug_text = format!("{created:?}");
    assert!(!debug_text.contains("dsh_super_secret_token"));
    assert!(debug_text.contains("<redacted>"));

    let server = FakeServer::start(vec![
        answer(
            200,
            r#"{"dashboard":{"panels":[],"uuid":"dash-1","slug":"ops","title":"Ops","description":"","folder":"","tags":[],"visibility":"company","isBuiltin":false,"defaultRange":"6h","refreshSeconds":30,"variables":[],"version":1,"createdAt":"2026-12-31T00:00:00Z","updatedAt":"2026-12-31T00:00:00Z"},"policy":{"lockedVariables":{"service":"api"},"allowRangeChange":false}}"#,
        ),
        answer(
            200,
            r#"{"defaultDays":30,"effectiveLogsDays":90,"effectiveTracesDays":90,"enforcementEnabled":true,"legalHold":false,"activeAllowances":[],"upgradeOffers":[]}"#,
        ),
        answer(
            200,
            r#"{"data":{"metric":"http.server.duration","kind":"gauge","aggregate":"p95","start":"2026-12-31T00:00:00Z","end":"2026-12-31T01:00:00Z","stepSeconds":60,"omittedLines":0,"lastObservedAt":"2026-12-31T00:59:00Z","lines":[]},"count":0,"hasMore":false,"source":"postgres_raw"}"#,
        ),
        answer(
            200,
            r#"{"data":[],"count":0,"hasMore":false,"source":"postgres_raw"}"#,
        ),
    ]);

    let shared = custd_sdk::read_shared_dashboard(&server.base_url, "dsh_public_tok").unwrap();
    assert_eq!(shared.dashboard.slug, "ops");
    let shared_req = server.next();
    assert_eq!(
        shared_req.header("x-dashboard-share-token"),
        Some("dsh_public_tok")
    );
    assert_eq!(shared_req.header("authorization"), None);

    let client = CustdClient::new(&server.base_url, "t");
    let retention = client.get_telemetry_retention("acme").unwrap();
    assert_eq!(retention.effective_logs_days, 90);
    assert_eq!(
        server.next().target,
        "/api/v1/companies/acme/telemetry/retention"
    );

    let metric = client
        .query_telemetry_metric(&custd_sdk::TelemetryMetricQuery {
            metric: "http.server.duration".into(),
            aggregate: Some(custd_sdk::TelemetryMetricAggregate::P95),
            filters: vec![custd_sdk::TelemetryMetricLabelMatch {
                label: "http.route".into(),
                prefixes: vec!["/api/".into()],
                ..Default::default()
            }],
            ..Default::default()
        })
        .unwrap();
    assert_eq!(
        metric.data.last_observed_at.as_deref(),
        Some("2026-12-31T00:59:00Z")
    );
    let metric_sent: serde_json::Value = serde_json::from_str(&server.next().body).unwrap();
    assert_eq!(metric_sent["aggregate"], "p95");
    assert_eq!(metric_sent["filters"][0]["prefixes"], json!(["/api/"]));

    let _ = client
        .search_telemetry_logs(&custd_sdk::TelemetryLogFilter {
            environment: Some("production".into()),
            attributes: std::collections::BTreeMap::from([("tenant".into(), "acme".into())]),
            attribute_in: std::collections::BTreeMap::from([(
                "http.method".into(),
                vec!["GET".into(), "POST".into()],
            )]),
            attribute_prefixes: std::collections::BTreeMap::from([(
                "http.route".into(),
                "/api/".into(),
            )]),
            ..Default::default()
        })
        .unwrap();
    let log_sent: serde_json::Value = serde_json::from_str(&server.next().body).unwrap();
    assert_eq!(log_sent["environment"], "production");
    assert_eq!(log_sent["attributes"]["tenant"], "acme");
    assert_eq!(
        log_sent["attributeIn"]["http.method"],
        json!(["GET", "POST"])
    );
    assert_eq!(log_sent["attributePrefixes"]["http.route"], "/api/");
}

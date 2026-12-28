//! End-to-end tests of AppClient Steps 2–6 sub-clients against FakeCustd.

use std::collections::BTreeMap;

use std::time::{Duration, UNIX_EPOCH};

use custd_sdk::testing::FakeCustd;
use custd_sdk::{
    AppAuditEvent, AppAuditEventBatch, AppAuditOutcome, CommitCSVImportRequest,
    CreateCSVImportRequest, CreateKeyRequest, CreateWebhookRequest, CustdClient, Document,
    EmitWebhookRequest, EnqueueJobRequest, EntitlementCheckRequest, IndexSearchDocumentsRequest,
    MarkAllReadRequest, NotifyRequest, OrgInvitationCreateRequest, OrgMember,
    OrgMemberRolesUpdateRequest, ProcessingCsvExportRequest, PublishPDFTemplateRequest,
    RenderPDFRequest, RotateSigningSecretRequest, SIGNING_SECRET_ROTATION_IN_PROGRESS_CODE,
    SearchQueryRequest, UpdatePreferencesRequest, UpsertFeatureFlagRequest, UpsertOrgPlanRequest,
    UpsertPlanRequest,
};
use serde_json::Value;

#[test]
fn steps_2_to_6_end_to_end_with_fake_custd() {
    let fake = FakeCustd::new();
    let client = fake.client();
    let app = client.app();
    let org_id = "org-1";

    // Step 2: Teams
    fake.add_org_member(
        org_id,
        OrgMember {
            membership_id: "mem-1".to_owned(),
            subject: "user-1".to_owned(),
            role: "administrator".to_owned(),
            roles: vec!["administrator".to_owned()],
            permissions: vec!["team.manage".to_owned(), "read".to_owned()],
            joined_at: "2026-01-01T00:00:00Z".to_owned(),
            email: Some("ada@example.com".to_owned()),
            email_verified: true,
        },
    );
    fake.add_org_member(
        org_id,
        OrgMember {
            membership_id: "mem-2".to_owned(),
            subject: "user-2".to_owned(),
            role: "member".to_owned(),
            roles: vec!["member".to_owned()],
            permissions: vec!["read".to_owned()],
            joined_at: "2026-01-01T00:00:00Z".to_owned(),
            email: Some("grace@example.com".to_owned()),
            email_verified: true,
        },
    );
    let inv = app
        .teams()
        .create_invitation(
            org_id,
            &OrgInvitationCreateRequest {
                email: "new@example.com".to_owned(),
                role: Some("member".to_owned()),
                actor_subject: Some("user-1".to_owned()),
                ..OrgInvitationCreateRequest::default()
            },
        )
        .expect("create invitation");
    assert!(!inv.invite_token.is_empty());
    let members = app.teams().list_members(org_id).expect("list members");
    assert_eq!(members.members.len(), 2);
    assert!(members.members.iter().all(|m| m.email_verified));
    assert_eq!(members.invitations.len(), 1);
    app.teams()
        .update_member_roles(
            org_id,
            "mem-2",
            &OrgMemberRolesUpdateRequest {
                role: Some("administrator".to_owned()),
                actor_subject: Some("user-1".to_owned()),
                ..OrgMemberRolesUpdateRequest::default()
            },
        )
        .expect("update roles");
    let orgs = app
        .teams()
        .list_principal_organisations("user-1")
        .expect("list principal orgs");
    assert_eq!(orgs.organisations.len(), 1);
    app.teams()
        .revoke_invitation(org_id, &inv.invitation.invitation_id, "user-1")
        .expect("revoke invite");
    app.teams()
        .remove_member(org_id, "mem-2", "user-1")
        .expect("remove member");

    // Step 3: Notification Centre
    let notif = app
        .inbox()
        .notify(&NotifyRequest {
            source_key: "src-1".to_owned(),
            recipient_subject: "user-1".to_owned(),
            event_key: "welcome".to_owned(),
            title: "Hello".to_owned(),
            body: "World".to_owned(),
            ..NotifyRequest::default()
        })
        .expect("notify");
    let notif_id = notif.notification_id.expect("notification id");
    let inbox = app
        .inbox()
        .list("user-1", None, Some(true), None)
        .expect("list inbox");
    assert_eq!(inbox.unread_count, 1);
    app.inbox()
        .mark_read("user-1", &notif_id)
        .expect("mark read");
    app.inbox()
        .mark_all_read("user-1", &MarkAllReadRequest::default(), None)
        .expect("mark all read");
    app.inbox()
        .update_preferences(
            "user-1",
            &UpdatePreferencesRequest {
                quiet_hours_enabled: true,
                timezone: "UTC".to_owned(),
                ..UpdatePreferencesRequest::default()
            },
        )
        .expect("update prefs");
    let prefs = app.inbox().get_preferences("user-1").expect("get prefs");
    assert!(prefs.quiet_hours_enabled);

    // Step 4: Customer API Keys, Org Audit, Webhooks, Durable Jobs
    let created_key = app
        .api_keys()
        .create(
            org_id,
            &CreateKeyRequest {
                name: "CI".to_owned(),
                scopes: vec!["read".to_owned()],
                actor_subject: Some("user-1".to_owned()),
                ..CreateKeyRequest::default()
            },
        )
        .expect("create api key");
    assert!(!created_key.raw_key.is_empty());
    assert!(
        app.api_keys()
            .verify(&created_key.raw_key)
            .expect("verify")
            .valid
    );
    app.api_keys()
        .revoke(org_id, &created_key.key.id, "user-1")
        .expect("revoke");
    assert!(
        !app.api_keys()
            .verify(&created_key.raw_key)
            .expect("verify revoked")
            .valid
    );

    app.audit()
        .record_environment_events(&AppAuditEventBatch {
            events: vec![AppAuditEvent {
                event_id: "ev-1".to_owned(),
                action: "doc.update".to_owned(),
                resource_type: "doc".to_owned(),
                outcome: AppAuditOutcome::Success,
                occurred_at: "2026-01-01T00:00:00Z".to_owned(),
                resource_id: None,
                actor_subject: None,
                changed_fields: vec![],
                organisation_id: None,
            }],
        })
        .expect("record audit");
    let org_audit = app
        .audit()
        .list_org_events(org_id, None, Some("doc.update"), None, None)
        .expect("list org audit");
    assert_eq!(org_audit.events.len(), 1);

    let wh = app
        .webhooks()
        .create(
            org_id,
            &CreateWebhookRequest {
                url: "https://customer.example/hook".to_owned(),
                events: vec!["invoice.paid".to_owned()],
                enabled: Some(true),
            },
        )
        .expect("create webhook");
    assert!(!wh.signing_secret.is_empty());
    let mut wh_payload = BTreeMap::new();
    wh_payload.insert("id".to_owned(), Value::String("1".to_owned()));
    let emitted = app
        .webhooks()
        .emit(
            org_id,
            &EmitWebhookRequest {
                event_type: "invoice.paid".to_owned(),
                payload: wh_payload,
                event_id: None,
            },
        )
        .expect("emit webhook");
    assert_eq!(emitted.matched_count, 1);
    app.webhooks()
        .replay_delivery(org_id, &emitted.deliveries[0].id)
        .expect("replay delivery");
    app.webhooks().delete(org_id, &wh.id).expect("delete wh");

    let job = app
        .jobs()
        .enqueue(&EnqueueJobRequest {
            job_key: "sync".to_owned(),
            target_url: "https://app.example/jobs/sync".to_owned(),
            ..EnqueueJobRequest::default()
        })
        .expect("enqueue job");
    assert_eq!(job.status, "queued");
    assert_eq!(
        app.jobs().cancel(&job.id).expect("cancel").status,
        "cancelled"
    );
    fake.set_job_status(&job.id, "needs_attention");
    assert_eq!(app.jobs().retry(&job.id).expect("retry").status, "queued");

    // Step 5: Plans, Entitlements, Feature Flags
    let mut limits = BTreeMap::new();
    limits.insert("seats".to_owned(), 5);
    app.entitlements()
        .upsert_plan(
            "pro",
            &UpsertPlanRequest {
                name: "Pro".to_owned(),
                features: vec!["sso".to_owned()],
                limits,
                ..UpsertPlanRequest::default()
            },
        )
        .expect("upsert plan");
    app.entitlements()
        .upsert_org_plan(
            org_id,
            &UpsertOrgPlanRequest {
                plan_key: "pro".to_owned(),
                ..UpsertOrgPlanRequest::default()
            },
        )
        .expect("upsert org plan");
    assert!(app.entitlements().may(org_id, "sso").expect("may sso"));
    assert!(
        !app.entitlements()
            .may(org_id, "enterprise")
            .expect("may enterprise")
    );

    let mut overrides = BTreeMap::new();
    overrides.insert(org_id.to_owned(), true);
    app.feature_flags()
        .upsert(
            "dark_mode",
            &UpsertFeatureFlagRequest {
                description: Some("Dark mode".to_owned()),
                default_enabled: Some(false),
                org_overrides: overrides,
                rollout_percent: None,
            },
        )
        .expect("upsert flag");
    assert!(
        app.feature_flags()
            .is_enabled(org_id, "dark_mode", false)
            .expect("is_enabled")
    );

    // Step 6: Search, CSV Import/Export, PDF
    app.search()
        .index_documents(
            org_id,
            &IndexSearchDocumentsRequest {
                documents: vec![Document {
                    doc_id: "d1".to_owned(),
                    entity_type: "invoice".to_owned(),
                    title: "Acme Invoice".to_owned(),
                    body: "Total $50".to_owned(),
                    required_permissions: Some(vec!["billing.read".to_owned()]),
                    metadata: None,
                    updated_at: None,
                }],
            },
        )
        .expect("index search");
    let res = app
        .search()
        .query(
            org_id,
            &SearchQueryRequest {
                query: "Acme".to_owned(),
                caller_permissions: vec!["billing.read".to_owned()],
                ..SearchQueryRequest::default()
            },
        )
        .expect("query search");
    assert_eq!(res.total, 1);

    let imp = app
        .imports()
        .create(
            org_id,
            &CreateCSVImportRequest {
                filename: "contacts.csv".to_owned(),
                csv_content: "email\na@example.com\n".to_owned(),
                ..CreateCSVImportRequest::default()
            },
        )
        .expect("create import");
    assert_eq!(imp.total_rows, 1);
    app.imports()
        .commit(org_id, &imp.import_id, &CommitCSVImportRequest::default())
        .expect("commit");
    app.imports().undo(org_id, &imp.import_id).expect("undo");

    let mut row_map = BTreeMap::new();
    row_map.insert("note".to_owned(), Value::String("=SUM(A1:A2)".to_owned()));
    let exported = app
        .imports()
        .export_csv(
            org_id,
            &ProcessingCsvExportRequest {
                filename: Some("out.csv".to_owned()),
                columns: vec!["note".to_owned()],
                rows: vec![row_map],
                neutralize_formulas: true,
            },
        )
        .expect("export csv");
    assert!(exported.csv.contains("'=SUM(A1:A2)"));

    app.pdf()
        .publish_template(&PublishPDFTemplateRequest {
            template_key: "invoice".to_owned(),
            name: "Invoice".to_owned(),
            html_template: "<h1>Hi</h1>".to_owned(),
        })
        .expect("publish pdf template");
    let pdf = app
        .pdf()
        .render(&RenderPDFRequest {
            template_key: "invoice".to_owned(),
            ..RenderPDFRequest::default()
        })
        .expect("render pdf");
    assert!(pdf.byte_size > 0);
}

#[test]
fn entitlements_cold_cache_fails_closed_when_custd_unreachable() {
    let client = CustdClient::new("http://127.0.0.1:1", "fake-token");
    let app = client.app().with_environment_id("env-1");
    let res = app.entitlements().check_cached(
        "org-1",
        &EntitlementCheckRequest {
            feature: Some("sso".to_owned()),
            ..EntitlementCheckRequest::default()
        },
    );
    assert!(res.is_err());
    assert!(app.entitlements().may("org-1", "sso").is_err());
}

#[test]
fn fake_custd_notify_realistic_routing_and_quiet_hours() {
    let midnight = UNIX_EPOCH + Duration::from_secs(1_797_552_000);
    let fake = FakeCustd::new().with_clock(move || midnight);
    let client = fake.client();
    let app = client.app();

    // Email missing recipientEmail skips and falls through to SMS, returning queued.
    let sms_fallback = app
        .inbox()
        .notify(&NotifyRequest {
            source_key: "src-sms-1".to_owned(),
            recipient_subject: "patient-1".to_owned(),
            event_key: "appointment.reminder".to_owned(),
            title: "Reminder".to_owned(),
            body: "Appointment tomorrow".to_owned(),
            recipient_phone: Some("+27820001111".to_owned()),
            preferred_channels: vec!["email".to_owned(), "sms".to_owned()],
            ..NotifyRequest::default()
        })
        .expect("sms fallback notify");
    assert_eq!(sms_fallback.status, "queued");
    assert_eq!(sms_fallback.chosen_channel.as_deref(), Some("sms"));
    let sms_id = sms_fallback
        .notification_id
        .as_deref()
        .expect("sms notification id");
    assert!(!sms_id.is_empty());
    assert_eq!(sms_fallback.attempts.len(), 2);
    assert_eq!(sms_fallback.attempts[0].channel, "email");
    assert_eq!(sms_fallback.attempts[0].outcome, "skipped");
    assert_eq!(
        sms_fallback.attempts[0].reason.as_deref(),
        Some("missing_recipient_email")
    );
    assert_eq!(sms_fallback.attempts[1].channel, "sms");
    assert_eq!(sms_fallback.attempts[1].outcome, "queued");
    assert_eq!(
        sms_fallback.attempts[1].delivery_id.as_deref(),
        Some(sms_id)
    );

    // Email succeeds with status="queued".
    let email_queued = app
        .inbox()
        .notify(&NotifyRequest {
            source_key: "src-email-1".to_owned(),
            recipient_subject: "patient-2".to_owned(),
            event_key: "appointment.reminder".to_owned(),
            title: "Reminder".to_owned(),
            body: "Appointment tomorrow".to_owned(),
            recipient_email: Some("patient@example.com".to_owned()),
            preferred_channels: vec!["email".to_owned()],
            ..NotifyRequest::default()
        })
        .expect("email queued notify");
    assert_eq!(email_queued.status, "queued");
    assert_eq!(email_queued.chosen_channel.as_deref(), Some("email"));
    let email_id = email_queued
        .notification_id
        .as_deref()
        .expect("email notification id");
    assert!(!email_id.is_empty());
    assert_eq!(email_queued.attempts.len(), 1);
    assert_eq!(email_queued.attempts[0].outcome, "queued");
    assert_eq!(
        email_queued.attempts[0].delivery_id.as_deref(),
        Some(email_id)
    );

    // Missing templateKey and body skips all channels and returns failed with empty channel/id.
    let failed = app
        .inbox()
        .notify(&NotifyRequest {
            source_key: "src-fail-1".to_owned(),
            recipient_subject: "patient-3".to_owned(),
            event_key: "appointment.reminder".to_owned(),
            title: "Reminder".to_owned(),
            body: String::new(),
            recipient_email: Some("patient@example.com".to_owned()),
            recipient_phone: Some("+27820001111".to_owned()),
            preferred_channels: vec!["email".to_owned(), "sms".to_owned()],
            ..NotifyRequest::default()
        })
        .expect("failed notify");
    assert_eq!(failed.status, "failed");
    assert_eq!(failed.chosen_channel.as_deref(), Some(""));
    assert_eq!(failed.notification_id.as_deref(), Some(""));
    assert_eq!(failed.attempts.len(), 2);
    assert_eq!(
        failed.attempts[0].reason.as_deref(),
        Some("missing_template")
    );
    assert_eq!(
        failed.attempts[1].reason.as_deref(),
        Some("missing_template")
    );

    // in_app delivers immediately with deliveryId == notificationId.
    let in_app = app
        .inbox()
        .notify(&NotifyRequest {
            source_key: "src-inapp-1".to_owned(),
            recipient_subject: "patient-4".to_owned(),
            event_key: "welcome".to_owned(),
            title: "Welcome".to_owned(),
            body: "Hello".to_owned(),
            preferred_channels: vec!["in_app".to_owned()],
            ..NotifyRequest::default()
        })
        .expect("in_app notify");
    assert_eq!(in_app.status, "delivered");
    assert_eq!(in_app.chosen_channel.as_deref(), Some("in_app"));
    let in_app_id = in_app
        .notification_id
        .as_deref()
        .expect("in_app notification id");
    assert!(!in_app_id.is_empty());
    assert_eq!(in_app.attempts.len(), 1);
    assert_eq!(in_app.attempts[0].outcome, "delivered");
    assert_eq!(in_app.attempts[0].delivery_id.as_deref(), Some(in_app_id));

    // Quiet hours (non-urgent) schedules AT MOST ONE external channel (never both email and sms).
    app.inbox()
        .update_preferences(
            "patient-quiet",
            &UpdatePreferencesRequest {
                quiet_hours_enabled: true,
                quiet_hours_start: Some("22:00".to_owned()),
                quiet_hours_end: Some("07:00".to_owned()),
                timezone: "UTC".to_owned(),
                ..UpdatePreferencesRequest::default()
            },
        )
        .expect("update quiet prefs");
    let quiet_res = app
        .inbox()
        .notify(&NotifyRequest {
            source_key: "src-quiet-1".to_owned(),
            recipient_subject: "patient-quiet".to_owned(),
            event_key: "appointment.reminder".to_owned(),
            title: "Reminder".to_owned(),
            body: "See you soon".to_owned(),
            recipient_email: Some("quiet@example.com".to_owned()),
            recipient_phone: Some("+27820002222".to_owned()),
            preferred_channels: vec!["email".to_owned(), "sms".to_owned()],
            ..NotifyRequest::default()
        })
        .expect("quiet notify");
    assert_eq!(quiet_res.status, "deferred_quiet_hours");
    assert!(quiet_res.delayed_until.is_some());
    assert_eq!(quiet_res.chosen_channel.as_deref(), Some("email"));
    let deferred: Vec<_> = quiet_res
        .attempts
        .iter()
        .filter(|a| a.outcome == "deferred_quiet_hours")
        .collect();
    assert_eq!(deferred.len(), 1);
    assert_eq!(deferred[0].channel, "email");

    // Urgent bypasses quiet hours and immediately queues email.
    let urgent_res = app
        .inbox()
        .notify(&NotifyRequest {
            source_key: "src-quiet-urgent".to_owned(),
            recipient_subject: "patient-quiet".to_owned(),
            event_key: "security.alert".to_owned(),
            title: "Urgent".to_owned(),
            body: "Act now".to_owned(),
            recipient_email: Some("quiet@example.com".to_owned()),
            recipient_phone: Some("+27820002222".to_owned()),
            urgent: Some(true),
            preferred_channels: vec!["email".to_owned(), "sms".to_owned()],
            ..NotifyRequest::default()
        })
        .expect("urgent notify");
    assert_eq!(urgent_res.status, "queued");
    assert_eq!(urgent_res.chosen_channel.as_deref(), Some("email"));
}

#[test]
fn search_refuses_a_document_that_does_not_say_who_may_see_it() {
    let fake = FakeCustd::new();
    let search = fake.client().app().search();
    let index = |required_permissions| {
        let document = Document {
            doc_id: "d1".to_owned(),
            required_permissions,
            ..Document::default()
        };
        search.index_documents(
            "org-1",
            &IndexSearchDocumentsRequest {
                documents: vec![document],
            },
        )
    };

    let refused = index(None).expect_err("undeclared permissions");
    assert!(matches!(refused, custd_sdk::Error::Api(ref api) if api.status == 422));
    index(Some(vec![])).expect("visible to the whole organisation");
}

fn refused_status<T>(result: custd_sdk::Result<T>) -> u16 {
    match result {
        Err(custd_sdk::Error::Api(api)) => api.status,
        _ => 0,
    }
}

#[test]
fn an_organisation_change_that_names_nobody_is_refused() {
    let fake = FakeCustd::new();
    fake.add_org_member(
        "org-1",
        OrgMember {
            membership_id: "mem-1".to_owned(),
            subject: "user-1".to_owned(),
            role: "member".to_owned(),
            permissions: vec!["read".to_owned()],
            ..OrgMember::default()
        },
    );
    let app = fake.client().app();
    let create_key = |scopes: &[&str], actor: Option<&str>| {
        app.api_keys().create(
            "org-1",
            &CreateKeyRequest {
                name: "CI".to_owned(),
                scopes: scopes.iter().map(|s| (*s).to_owned()).collect(),
                actor_subject: actor.map(str::to_owned),
                ..CreateKeyRequest::default()
            },
        )
    };
    let invitation = OrgInvitationCreateRequest {
        email: "a@example.com".to_owned(),
        ..OrgInvitationCreateRequest::default()
    };
    let roles = OrgMemberRolesUpdateRequest {
        role: Some("member".to_owned()),
        ..OrgMemberRolesUpdateRequest::default()
    };
    let statuses = [
        refused_status(app.teams().create_invitation("org-1", &invitation)),
        refused_status(app.teams().update_member_roles("org-1", "mem-1", &roles)),
        refused_status(app.teams().remove_member("org-1", "mem-1", "")),
        refused_status(create_key(&["read"], None)),
        refused_status(create_key(&["read", "write"], Some("user-1"))),
    ];
    assert_eq!(statuses, [403; 5]);
    let created = create_key(&["read"], Some("user-1")).expect("create key");
    assert_eq!(created.key.created_by, "user-1");
}

#[test]
fn a_plan_in_use_stays_and_the_job_secret_rotates() {
    let app = FakeCustd::new().client().app();
    let entitlements = app.entitlements();
    entitlements
        .upsert_plan(
            "pro",
            &UpsertPlanRequest {
                name: "Pro".to_owned(),
                ..UpsertPlanRequest::default()
            },
        )
        .expect("upsert plan");
    entitlements
        .upsert_org_plan(
            "org-1",
            &UpsertOrgPlanRequest {
                plan_key: "pro".to_owned(),
                ..UpsertOrgPlanRequest::default()
            },
        )
        .expect("assign plan");
    assert_eq!(refused_status(entitlements.delete_plan("pro")), 409);

    let before = app.jobs().signing_secret().expect("secret");
    assert!(!before.signing_secret.is_empty());
    assert_eq!(before.previous_signing_secret, None);
    assert_eq!(before.previous_signing_secret_expires_at, None);

    let rotated = app.jobs().rotate_signing_secret(None).expect("rotate");
    assert_ne!(before.signing_secret, rotated.signing_secret);
    assert_eq!(
        rotated.previous_signing_secret.as_deref(),
        Some(before.signing_secret.as_str())
    );
    let expires_at = rotated
        .previous_signing_secret_expires_at
        .as_deref()
        .expect("previous_signing_secret_expires_at");
    assert!(
        expires_at.ends_with('Z'),
        "expected UTC RFC3339: {expires_at}"
    );
    assert_eq!(
        expires_at.len(),
        20,
        "expected YYYY-MM-DDTHH:MM:SSZ: {expires_at}"
    );

    let after = app.jobs().signing_secret().expect("secret after rotate");
    assert_eq!(after, rotated);

    let dbg = format!("{rotated:?}");
    assert!(!dbg.contains(&rotated.signing_secret));
    assert!(!dbg.contains(&before.signing_secret));
    assert_eq!(dbg.matches("<redacted>").count(), 2, "got: {dbg}");
    assert!(dbg.contains(expires_at), "got: {dbg}");

    match app.jobs().rotate_signing_secret(None) {
        Err(custd_sdk::Error::Api(refused)) => assert_eq!(
            (refused.status, refused.code()),
            (409, Some(SIGNING_SECRET_ROTATION_IN_PROGRESS_CODE))
        ),
        other => panic!("a second rotation in the grace window = {other:?}"),
    }
    let rotated_again = app
        .jobs()
        .rotate_signing_secret(Some(&RotateSigningSecretRequest {
            force: Some(true),
            ..RotateSigningSecretRequest::default()
        }))
        .expect("rotate again");
    assert_ne!(rotated.signing_secret, rotated_again.signing_secret);
    assert_eq!(
        rotated_again.previous_signing_secret.as_deref(),
        Some(rotated.signing_secret.as_str())
    );
    assert!(rotated_again.previous_signing_secret_expires_at.is_some());

    let revoked = app
        .jobs()
        .rotate_signing_secret(Some(&RotateSigningSecretRequest {
            revoke_previous: Some(true),
            ..RotateSigningSecretRequest::default()
        }))
        .expect("revoke");
    assert_eq!(revoked.previous_signing_secret, None);
}

fn assert_privilege_refused<T: std::fmt::Debug>(result: custd_sdk::Result<T>, context: &str) {
    match result {
        Err(custd_sdk::Error::Api(api)) => {
            assert_eq!(api.status, 403, "{context}: expected 403, got {api:?}");
            assert_eq!(
                api.code(),
                Some("privilege_escalation_refused"),
                "{context}: expected privilege_escalation_refused, got {api:?}"
            );
        }
        other => panic!("{context}: expected 403 Api error, got {other:?}"),
    }
}

fn seed_member(
    fake: &FakeCustd,
    org_id: &str,
    membership_id: &str,
    subject: &str,
    role: &str,
    permissions: &[&str],
) {
    fake.add_org_member(
        org_id,
        OrgMember {
            membership_id: membership_id.to_owned(),
            subject: subject.to_owned(),
            role: role.to_owned(),
            roles: vec![role.to_owned()],
            permissions: permissions.iter().map(|p| (*p).to_owned()).collect(),
            ..OrgMember::default()
        },
    );
}

#[test]
fn team_write_authorization_refuses_viewer_member_without_manage_and_non_member() {
    let fake = FakeCustd::new();
    let org_id = "org-1";
    seed_member(&fake, org_id, "mem-admin", "admin-1", "administrator", &[]);
    seed_member(&fake, org_id, "mem-viewer", "viewer-1", "viewer", &[]);
    seed_member(
        &fake,
        org_id,
        "mem-viewer-target",
        "viewer-2",
        "viewer",
        &[],
    );
    seed_member(&fake, org_id, "mem-plain", "member-1", "member", &["read"]);
    seed_member(&fake, org_id, "mem-target", "member-2", "member", &["read"]);

    let app = fake.client().app();
    let teams = app.teams();

    let viewer_inv = teams
        .create_invitation(
            org_id,
            &OrgInvitationCreateRequest {
                email: "viewer-pending@example.com".to_owned(),
                role: Some("viewer".to_owned()),
                actor_subject: Some("admin-1".to_owned()),
                ..OrgInvitationCreateRequest::default()
            },
        )
        .expect("admin creates viewer invite");
    let member_inv = teams
        .create_invitation(
            org_id,
            &OrgInvitationCreateRequest {
                email: "member-pending@example.com".to_owned(),
                role: Some("member".to_owned()),
                actor_subject: Some("admin-1".to_owned()),
                ..OrgInvitationCreateRequest::default()
            },
        )
        .expect("admin creates member invite");

    // Viewer is refused on all 4 team write operations even targeting viewer.
    assert_privilege_refused(
        teams.create_invitation(
            org_id,
            &OrgInvitationCreateRequest {
                email: "v@example.com".to_owned(),
                role: Some("viewer".to_owned()),
                actor_subject: Some("viewer-1".to_owned()),
                ..OrgInvitationCreateRequest::default()
            },
        ),
        "viewer invite viewer",
    );
    assert_privilege_refused(
        teams.revoke_invitation(org_id, &viewer_inv.invitation.invitation_id, "viewer-1"),
        "viewer revoke viewer invite",
    );
    assert_privilege_refused(
        teams.update_member_roles(
            org_id,
            "mem-viewer-target",
            &OrgMemberRolesUpdateRequest {
                role: Some("viewer".to_owned()),
                actor_subject: Some("viewer-1".to_owned()),
                ..OrgMemberRolesUpdateRequest::default()
            },
        ),
        "viewer update viewer roles",
    );
    assert_privilege_refused(
        teams.remove_member(org_id, "mem-viewer-target", "viewer-1"),
        "viewer remove viewer",
    );

    // Member without team.manage is refused on all 4 team write operations for member and viewer.
    for (label, role, target_mem, target_inv) in [
        (
            "viewer",
            "viewer",
            "mem-viewer-target",
            viewer_inv.invitation.invitation_id.as_str(),
        ),
        (
            "member",
            "member",
            "mem-target",
            member_inv.invitation.invitation_id.as_str(),
        ),
    ] {
        assert_privilege_refused(
            teams.create_invitation(
                org_id,
                &OrgInvitationCreateRequest {
                    email: format!("new-{label}@example.com"),
                    role: Some(role.to_owned()),
                    actor_subject: Some("member-1".to_owned()),
                    ..OrgInvitationCreateRequest::default()
                },
            ),
            &format!("plain member invite {label}"),
        );
        assert_privilege_refused(
            teams.revoke_invitation(org_id, target_inv, "member-1"),
            &format!("plain member revoke {label} invite"),
        );
        assert_privilege_refused(
            teams.update_member_roles(
                org_id,
                target_mem,
                &OrgMemberRolesUpdateRequest {
                    role: Some(role.to_owned()),
                    actor_subject: Some("member-1".to_owned()),
                    ..OrgMemberRolesUpdateRequest::default()
                },
            ),
            &format!("plain member update {label} roles"),
        );
        assert_privilege_refused(
            teams.remove_member(org_id, target_mem, "member-1"),
            &format!("plain member remove {label}"),
        );
    }

    // Plain member can still create and revoke API keys bounded by their own permissions.
    let key = app
        .api_keys()
        .create(
            org_id,
            &CreateKeyRequest {
                name: "Member Key".to_owned(),
                scopes: vec!["read".to_owned()],
                actor_subject: Some("member-1".to_owned()),
                ..CreateKeyRequest::default()
            },
        )
        .expect("member without team.manage creates scoped api key");
    app.api_keys()
        .revoke(org_id, &key.key.id, "member-1")
        .expect("member without team.manage revokes api key");

    // Non-member actorSubject is refused on all 4 team write operations.
    assert_privilege_refused(
        teams.create_invitation(
            org_id,
            &OrgInvitationCreateRequest {
                email: "ghost@example.com".to_owned(),
                role: Some("viewer".to_owned()),
                actor_subject: Some("outsider-1".to_owned()),
                ..OrgInvitationCreateRequest::default()
            },
        ),
        "non-member invite",
    );
    assert_privilege_refused(
        teams.revoke_invitation(org_id, &viewer_inv.invitation.invitation_id, "outsider-1"),
        "non-member revoke invite",
    );
    assert_privilege_refused(
        teams.update_member_roles(
            org_id,
            "mem-viewer-target",
            &OrgMemberRolesUpdateRequest {
                role: Some("viewer".to_owned()),
                actor_subject: Some("outsider-1".to_owned()),
                ..OrgMemberRolesUpdateRequest::default()
            },
        ),
        "non-member update roles",
    );
    assert_privilege_refused(
        teams.remove_member(org_id, "mem-viewer-target", "outsider-1"),
        "non-member remove member",
    );
}

#[test]
fn team_write_authorization_bounds_member_with_team_manage_and_allows_administrator() {
    let fake = FakeCustd::new();
    let org_id = "org-1";
    seed_member(
        &fake,
        org_id,
        "mem-admin-1",
        "admin-1",
        "administrator",
        &[],
    );
    seed_member(
        &fake,
        org_id,
        "mem-admin-2",
        "admin-2",
        "administrator",
        &[],
    );
    seed_member(
        &fake,
        org_id,
        "mem-mgr",
        "manager-1",
        "member",
        &["team.manage"],
    );
    seed_member(&fake, org_id, "mem-viewer", "viewer-1", "viewer", &[]);
    seed_member(&fake, org_id, "mem-peer", "peer-1", "member", &[]);

    let app = fake.client().app();
    let teams = app.teams();

    // Admin creates an administrator invitation to test rank bound on revoke.
    let admin_inv = teams
        .create_invitation(
            org_id,
            &OrgInvitationCreateRequest {
                email: "future-admin@example.com".to_owned(),
                role: Some("administrator".to_owned()),
                actor_subject: Some("admin-1".to_owned()),
                ..OrgInvitationCreateRequest::default()
            },
        )
        .expect("admin invites administrator");

    // Member WITH team.manage is allowed on invite/revoke/update/remove for viewer and member.
    let inv_viewer = teams
        .create_invitation(
            org_id,
            &OrgInvitationCreateRequest {
                email: "new-viewer@example.com".to_owned(),
                role: Some("viewer".to_owned()),
                actor_subject: Some("manager-1".to_owned()),
                ..OrgInvitationCreateRequest::default()
            },
        )
        .expect("manager invites viewer");
    let inv_member = teams
        .create_invitation(
            org_id,
            &OrgInvitationCreateRequest {
                email: "new-member@example.com".to_owned(),
                role: Some("member".to_owned()),
                actor_subject: Some("manager-1".to_owned()),
                ..OrgInvitationCreateRequest::default()
            },
        )
        .expect("manager invites member");
    teams
        .revoke_invitation(org_id, &inv_viewer.invitation.invitation_id, "manager-1")
        .expect("manager revokes viewer invite");
    teams
        .revoke_invitation(org_id, &inv_member.invitation.invitation_id, "manager-1")
        .expect("manager revokes member invite");
    teams
        .update_member_roles(
            org_id,
            "mem-viewer",
            &OrgMemberRolesUpdateRequest {
                role: Some("member".to_owned()),
                actor_subject: Some("manager-1".to_owned()),
                ..OrgMemberRolesUpdateRequest::default()
            },
        )
        .expect("manager promotes viewer to member");
    teams
        .update_member_roles(
            org_id,
            "mem-peer",
            &OrgMemberRolesUpdateRequest {
                role: Some("viewer".to_owned()),
                actor_subject: Some("manager-1".to_owned()),
                ..OrgMemberRolesUpdateRequest::default()
            },
        )
        .expect("manager demotes member to viewer");
    teams
        .remove_member(org_id, "mem-viewer", "manager-1")
        .expect("manager removes member");
    teams
        .remove_member(org_id, "mem-peer", "manager-1")
        .expect("manager removes viewer");

    // Member WITH team.manage is refused on inviting, revoking, promoting to, modifying, or removing administrator.
    assert_privilege_refused(
        teams.create_invitation(
            org_id,
            &OrgInvitationCreateRequest {
                email: "escalated@example.com".to_owned(),
                role: Some("administrator".to_owned()),
                actor_subject: Some("manager-1".to_owned()),
                ..OrgInvitationCreateRequest::default()
            },
        ),
        "manager invite administrator",
    );
    assert_privilege_refused(
        teams.create_invitation(
            org_id,
            &OrgInvitationCreateRequest {
                email: "escalated-multi@example.com".to_owned(),
                roles: vec!["member".to_owned(), "administrator".to_owned()],
                actor_subject: Some("manager-1".to_owned()),
                ..OrgInvitationCreateRequest::default()
            },
        ),
        "manager invite administrator via roles",
    );
    assert_privilege_refused(
        teams.revoke_invitation(org_id, &admin_inv.invitation.invitation_id, "manager-1"),
        "manager revoke administrator invite",
    );
    assert_privilege_refused(
        teams.update_member_roles(
            org_id,
            "mem-mgr",
            &OrgMemberRolesUpdateRequest {
                role: Some("administrator".to_owned()),
                actor_subject: Some("manager-1".to_owned()),
                ..OrgMemberRolesUpdateRequest::default()
            },
        ),
        "manager promote self to administrator",
    );
    assert_privilege_refused(
        teams.update_member_roles(
            org_id,
            "mem-admin-2",
            &OrgMemberRolesUpdateRequest {
                role: Some("member".to_owned()),
                actor_subject: Some("manager-1".to_owned()),
                ..OrgMemberRolesUpdateRequest::default()
            },
        ),
        "manager demote administrator",
    );
    assert_privilege_refused(
        teams.remove_member(org_id, "mem-admin-2", "manager-1"),
        "manager remove administrator",
    );

    // Administrator (even with empty permissions) is allowed on all team writes including administrator targets.
    teams
        .revoke_invitation(org_id, &admin_inv.invitation.invitation_id, "admin-1")
        .expect("admin revokes administrator invite");
    teams
        .update_member_roles(
            org_id,
            "mem-admin-2",
            &OrgMemberRolesUpdateRequest {
                role: Some("member".to_owned()),
                actor_subject: Some("admin-1".to_owned()),
                ..OrgMemberRolesUpdateRequest::default()
            },
        )
        .expect("admin updates administrator roles");
    teams
        .update_member_roles(
            org_id,
            "mem-mgr",
            &OrgMemberRolesUpdateRequest {
                role: Some("administrator".to_owned()),
                actor_subject: Some("admin-1".to_owned()),
                ..OrgMemberRolesUpdateRequest::default()
            },
        )
        .expect("admin promotes member to administrator");
    teams
        .remove_member(org_id, "mem-admin-2", "admin-1")
        .expect("admin removes member");
    teams
        .remove_member(org_id, "mem-mgr", "admin-1")
        .expect("admin removes administrator");
}

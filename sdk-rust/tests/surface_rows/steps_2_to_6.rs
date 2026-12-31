//! Surface conformance rows for the 52 Steps 2–6 operations.

use std::collections::BTreeMap;

use custd_sdk::{
    AppPlan, AppPlanListResponse, CommitCSVImportRequest, CommitResult, CreateCSVImportRequest,
    CreateKeyRequest, CreateWebhookRequest, CreateWebhookResponse, CreatedKeyResponse, Document,
    DurableJob, EmitWebhookRequest, EmitWebhookResponse, EnqueueJobRequest,
    EntitlementCheckRequest, EntitlementCheckResponse, FeatureFlag, FeatureFlagListResponse,
    ImportDetail, ImportSummary, InboxResponse, IndexSearchDocumentsRequest,
    IndexSearchDocumentsResponse, KeyListResponse, ListDeliveriesResponse, ListDurableJobsStatus,
    ListJobsResponse, ListPDFTemplatesResponse, ListWebhooksResponse, MarkAllReadRequest,
    MarkAllReadResult, MarkReadResult, NotificationPreferences, NotifyRequest, NotifyResult,
    OrgAuditListResponse, OrgFeatureFlagsResponse, OrgInvitationCreateRequest,
    OrgInvitationCreated, OrgMemberListResponse, OrgMemberRolesResponse,
    OrgMemberRolesUpdateRequest, OrgPlanView, PatchCSVRowsRequest, PrincipalOrganisationsResponse,
    ProcessingCsvExportRequest, PublishPDFTemplateRequest, QueryResult, RenderPDFRequest,
    RenderPDFResponse, RowPatch, SearchQueryRequest, SigningSecretResponse, TemplateRecord,
    UndoResult, UpdateCSVMappingRequest, UpdatePreferencesRequest, UpdateWebhookRequest,
    UpdateWebhookResponse, UpsertFeatureFlagRequest, UpsertOrgPlanRequest, UpsertPlanRequest,
    VerifyKeyRequest, VerifyKeyResponse, WebhookDelivery,
};
use serde_json::Value;

use super::round_trip;
use crate::surface_conformance::{Row, bodiless, row, shape};

pub fn rows() -> Vec<Row> {
    vec![
        bodiless(
            "admin-api DELETE /api/v1/admin/environments/{environmentId}/feature-flags/{flagKey}",
            "/api/v1/admin/environments/env-1/feature-flags/dark_mode",
            |c| {
                let _ = c
                    .custd
                    .delete_environment_feature_flag("env-1", "dark_mode");
            },
        ),
        bodiless(
            "admin-api DELETE /api/v1/admin/environments/{environmentId}/organisations/{organisationId}/api-keys/{keyId}",
            "/api/v1/admin/environments/env-1/organisations/org-1/api-keys/key-1?actorSubject=u1",
            |c| {
                let _ =
                    c.custd
                        .revoke_environment_org_api_key("env-1", "org-1", "key-1", Some("u1"));
            },
        ),
        bodiless(
            "admin-api DELETE /api/v1/admin/environments/{environmentId}/organisations/{organisationId}/invitations/{invitationId}",
            "/api/v1/admin/environments/env-1/organisations/org-1/invitations/inv-1?actorSubject=u1",
            |c| {
                let _ = c.custd.revoke_environment_org_invitation(
                    "env-1",
                    "org-1",
                    "inv-1",
                    Some("u1"),
                );
            },
        ),
        bodiless(
            "admin-api DELETE /api/v1/admin/environments/{environmentId}/organisations/{organisationId}/members/{membershipId}",
            "/api/v1/admin/environments/env-1/organisations/org-1/members/mem-1?actorSubject=u1",
            |c| {
                let _ =
                    c.custd
                        .remove_environment_org_member("env-1", "org-1", "mem-1", Some("u1"));
            },
        ),
        bodiless(
            "admin-api DELETE /api/v1/admin/environments/{environmentId}/plans/{planKey}",
            "/api/v1/admin/environments/env-1/plans/pro",
            |c| {
                let _ = c.custd.delete_environment_plan("env-1", "pro");
            },
        ),
        row(
            "admin-api GET /api/v1/admin/environments/{environmentId}/feature-flags",
            "/api/v1/admin/environments/env-1/feature-flags",
            |c| {
                let _ = c.custd.list_environment_feature_flags("env-1");
            },
            round_trip::<FeatureFlagListResponse>,
        ),
        row(
            "admin-api GET /api/v1/admin/environments/{environmentId}/organisations/{organisationId}/api-keys",
            "/api/v1/admin/environments/env-1/organisations/org-1/api-keys",
            |c| {
                let _ = c.custd.list_environment_org_api_keys("env-1", "org-1");
            },
            round_trip::<KeyListResponse>,
        ),
        row(
            "admin-api GET /api/v1/admin/environments/{environmentId}/organisations/{organisationId}/audit-events",
            "/api/v1/admin/environments/env-1/organisations/org-1/audit-events?actorSubject=u1&action=item.create&resourceType=item&limit=20",
            |c| {
                let _ = c.custd.list_environment_org_audit_events(
                    "env-1",
                    "org-1",
                    Some("u1"),
                    Some("item.create"),
                    Some("item"),
                    Some(20),
                );
            },
            round_trip::<OrgAuditListResponse>,
        ),
        row(
            "admin-api GET /api/v1/admin/environments/{environmentId}/organisations/{organisationId}/feature-flags",
            "/api/v1/admin/environments/env-1/organisations/org-1/feature-flags",
            |c| {
                let _ = c.custd.list_environment_org_feature_flags("env-1", "org-1");
            },
            round_trip::<OrgFeatureFlagsResponse>,
        ),
        row(
            "admin-api GET /api/v1/admin/environments/{environmentId}/organisations/{organisationId}/members",
            "/api/v1/admin/environments/env-1/organisations/org-1/members",
            |c| {
                let _ = c.custd.list_environment_org_members("env-1", "org-1");
            },
            round_trip::<OrgMemberListResponse>,
        ),
        row(
            "admin-api GET /api/v1/admin/environments/{environmentId}/organisations/{organisationId}/plan",
            "/api/v1/admin/environments/env-1/organisations/org-1/plan",
            |c| {
                let _ = c.custd.get_environment_org_plan("env-1", "org-1");
            },
            round_trip::<OrgPlanView>,
        ),
        row(
            "admin-api GET /api/v1/admin/environments/{environmentId}/plans",
            "/api/v1/admin/environments/env-1/plans",
            |c| {
                let _ = c.custd.list_environment_plans("env-1");
            },
            round_trip::<AppPlanListResponse>,
        ),
        row(
            "admin-api GET /api/v1/admin/environments/{environmentId}/principals/{subject}/organisations",
            "/api/v1/admin/environments/env-1/principals/u1/organisations",
            |c| {
                let _ = c
                    .custd
                    .list_environment_principal_organisations("env-1", "u1");
            },
            round_trip::<PrincipalOrganisationsResponse>,
        ),
        row(
            "admin-api POST /api/v1/admin/environments/{environmentId}/api-keys/verify",
            "/api/v1/admin/environments/env-1/api-keys/verify",
            |c| {
                let _ = c.custd.verify_environment_api_key(
                    "env-1",
                    &VerifyKeyRequest {
                        key: "ck_live_0123456789abcdef".to_owned(),
                    },
                );
            },
            round_trip::<VerifyKeyResponse>,
        ),
        row(
            "admin-api POST /api/v1/admin/environments/{environmentId}/organisations/{organisationId}/api-keys",
            "/api/v1/admin/environments/env-1/organisations/org-1/api-keys",
            |c| {
                let _ = c.custd.create_environment_org_api_key(
                    "env-1",
                    "org-1",
                    &CreateKeyRequest {
                        name: "CI".to_owned(),
                        scopes: vec!["read".to_owned()],
                        ..CreateKeyRequest::default()
                    },
                );
            },
            round_trip::<CreatedKeyResponse>,
        ),
        row(
            "admin-api POST /api/v1/admin/environments/{environmentId}/organisations/{organisationId}/entitlements/check",
            "/api/v1/admin/environments/env-1/organisations/org-1/entitlements/check",
            |c| {
                let _ = c.custd.check_environment_org_entitlement(
                    "env-1",
                    "org-1",
                    &EntitlementCheckRequest {
                        feature: Some("sso".to_owned()),
                        ..EntitlementCheckRequest::default()
                    },
                );
            },
            round_trip::<EntitlementCheckResponse>,
        ),
        row(
            "admin-api POST /api/v1/admin/environments/{environmentId}/organisations/{organisationId}/invitations",
            "/api/v1/admin/environments/env-1/organisations/org-1/invitations",
            |c| {
                let _ = c.custd.create_environment_org_invitation(
                    "env-1",
                    "org-1",
                    &OrgInvitationCreateRequest {
                        email: "a@example.com".to_owned(),
                        role: Some("member".to_owned()),
                        ..OrgInvitationCreateRequest::default()
                    },
                );
            },
            round_trip::<OrgInvitationCreated>,
        ),
        row(
            "admin-api PUT /api/v1/admin/environments/{environmentId}/feature-flags/{flagKey}",
            "/api/v1/admin/environments/env-1/feature-flags/dark_mode",
            |c| {
                let _ = c.custd.upsert_environment_feature_flag(
                    "env-1",
                    "dark_mode",
                    &UpsertFeatureFlagRequest {
                        description: Some("Dark mode".to_owned()),
                        ..UpsertFeatureFlagRequest::default()
                    },
                );
            },
            round_trip::<FeatureFlag>,
        ),
        row(
            "admin-api PUT /api/v1/admin/environments/{environmentId}/organisations/{organisationId}/members/{membershipId}/roles",
            "/api/v1/admin/environments/env-1/organisations/org-1/members/mem-1/roles",
            |c| {
                let _ = c.custd.update_environment_org_member_roles(
                    "env-1",
                    "org-1",
                    "mem-1",
                    &OrgMemberRolesUpdateRequest {
                        role: Some("admin".to_owned()),
                        ..OrgMemberRolesUpdateRequest::default()
                    },
                );
            },
            round_trip::<OrgMemberRolesResponse>,
        ),
        row(
            "admin-api PUT /api/v1/admin/environments/{environmentId}/organisations/{organisationId}/plan",
            "/api/v1/admin/environments/env-1/organisations/org-1/plan",
            |c| {
                let _ = c.custd.upsert_environment_org_plan(
                    "env-1",
                    "org-1",
                    &UpsertOrgPlanRequest {
                        plan_key: "pro".to_owned(),
                        ..UpsertOrgPlanRequest::default()
                    },
                );
            },
            round_trip::<OrgPlanView>,
        ),
        row(
            "admin-api PUT /api/v1/admin/environments/{environmentId}/plans/{planKey}",
            "/api/v1/admin/environments/env-1/plans/pro",
            |c| {
                let _ = c.custd.upsert_environment_plan(
                    "env-1",
                    "pro",
                    &UpsertPlanRequest {
                        name: "Pro".to_owned(),
                        ..UpsertPlanRequest::default()
                    },
                );
            },
            round_trip::<AppPlan>,
        ),
        bodiless(
            "notification-api DELETE /v1/notifications/environments/{environmentId}/organisations/{organisationId}/webhooks/{webhookId}",
            "/v1/notifications/environments/env-1/organisations/org-1/webhooks/wh-1",
            |c| {
                let _ = c.custd.delete_customer_webhook("env-1", "org-1", "wh-1");
            },
        ),
        row(
            "notification-api GET /v1/notifications/environments/{environmentId}/inbox/{recipientSubject}",
            "/v1/notifications/environments/env-1/inbox/u1?organisationId=org-1&unreadOnly=true&limit=25",
            |c| {
                let _ = c.custd.list_recipient_inbox(
                    "env-1",
                    "u1",
                    Some("org-1"),
                    Some(true),
                    Some(25),
                );
            },
            round_trip::<InboxResponse>,
        ),
        row(
            "notification-api GET /v1/notifications/environments/{environmentId}/jobs",
            "/v1/notifications/environments/env-1/jobs?status=queued&organisationId=org-1&jobKey=sync&limit=20",
            |c| {
                let _ = c.custd.list_durable_jobs(
                    "env-1",
                    Some(ListDurableJobsStatus::Queued),
                    Some("org-1"),
                    Some("sync"),
                    Some(20),
                );
            },
            round_trip::<ListJobsResponse>,
        ),
        row(
            "notification-api GET /v1/notifications/environments/{environmentId}/jobs/{jobId}",
            "/v1/notifications/environments/env-1/jobs/job-1",
            |c| {
                let _ = c.custd.get_durable_job("env-1", "job-1");
            },
            round_trip::<DurableJob>,
        ),
        row(
            "notification-api GET /v1/notifications/environments/{environmentId}/organisations/{organisationId}/webhooks",
            "/v1/notifications/environments/env-1/organisations/org-1/webhooks",
            |c| {
                let _ = c.custd.list_customer_webhooks("env-1", "org-1");
            },
            round_trip::<ListWebhooksResponse>,
        ),
        row(
            "notification-api GET /v1/notifications/environments/{environmentId}/organisations/{organisationId}/webhooks/{webhookId}/deliveries",
            "/v1/notifications/environments/env-1/organisations/org-1/webhooks/wh-1/deliveries?limit=20",
            |c| {
                let _ =
                    c.custd
                        .list_customer_webhook_deliveries("env-1", "org-1", "wh-1", Some(20));
            },
            round_trip::<ListDeliveriesResponse>,
        ),
        row(
            "notification-api GET /v1/notifications/environments/{environmentId}/preferences/{recipientSubject}",
            "/v1/notifications/environments/env-1/preferences/u1",
            |c| {
                let _ = c.custd.get_notification_preferences("env-1", "u1");
            },
            round_trip::<NotificationPreferences>,
        ),
        row(
            "notification-api PATCH /v1/notifications/environments/{environmentId}/organisations/{organisationId}/webhooks/{webhookId}",
            "/v1/notifications/environments/env-1/organisations/org-1/webhooks/wh-1",
            |c| {
                let _ = c.custd.update_customer_webhook(
                    "env-1",
                    "org-1",
                    "wh-1",
                    &UpdateWebhookRequest {
                        url: Some("https://example.com/hook".to_owned()),
                        ..UpdateWebhookRequest::default()
                    },
                );
            },
            round_trip::<UpdateWebhookResponse>,
        ),
        row(
            "notification-api POST /v1/notifications/environments/{environmentId}/inbox/{recipientSubject}/read-all",
            "/v1/notifications/environments/env-1/inbox/u1/read-all?organisationId=org-1",
            |c| {
                let _ = c.custd.mark_all_inbox_notifications_read(
                    "env-1",
                    "u1",
                    &MarkAllReadRequest {
                        organisation_id: Some("org-1".to_owned()),
                    },
                    Some("org-1"),
                );
            },
            round_trip::<MarkAllReadResult>,
        ),
        row(
            "notification-api POST /v1/notifications/environments/{environmentId}/inbox/{recipientSubject}/{notificationId}/read",
            "/v1/notifications/environments/env-1/inbox/u1/n-1/read",
            |c| {
                let _ = c.custd.mark_inbox_notification_read("env-1", "u1", "n-1");
            },
            round_trip::<MarkReadResult>,
        ),
        row(
            "notification-api POST /v1/notifications/environments/{environmentId}/jobs",
            "/v1/notifications/environments/env-1/jobs",
            |c| {
                let _ = c.custd.enqueue_durable_job(
                    "env-1",
                    &EnqueueJobRequest {
                        job_key: "sync".to_owned(),
                        target_url: "https://example.com/jobs/sync".to_owned(),
                        ..EnqueueJobRequest::default()
                    },
                );
            },
            round_trip::<DurableJob>,
        ),
        row(
            "notification-api POST /v1/notifications/environments/{environmentId}/jobs/{jobId}/cancel",
            "/v1/notifications/environments/env-1/jobs/job-1/cancel",
            |c| {
                let _ = c.custd.cancel_durable_job("env-1", "job-1");
            },
            round_trip::<DurableJob>,
        ),
        row(
            "notification-api GET /v1/notifications/environments/{environmentId}/jobs/signing-secret",
            "/v1/notifications/environments/env-1/jobs/signing-secret",
            |c| {
                let _ = c.custd.get_durable_job_signing_secret("env-1");
            },
            round_trip::<SigningSecretResponse>,
        ),
        row(
            "notification-api POST /v1/notifications/environments/{environmentId}/jobs/signing-secret/rotate",
            "/v1/notifications/environments/env-1/jobs/signing-secret/rotate",
            |c| {
                let _ = c.custd.rotate_durable_job_signing_secret("env-1", None);
            },
            round_trip::<SigningSecretResponse>,
        ),
        row(
            "notification-api POST /v1/notifications/environments/{environmentId}/jobs/{jobId}/retry",
            "/v1/notifications/environments/env-1/jobs/job-1/retry",
            |c| {
                let _ = c.custd.retry_durable_job("env-1", "job-1");
            },
            round_trip::<DurableJob>,
        ),
        row(
            "notification-api POST /v1/notifications/environments/{environmentId}/notify",
            "/v1/notifications/environments/env-1/notify",
            |c| {
                let _ = c.custd.notify_recipient(
                    "env-1",
                    &NotifyRequest {
                        source_key: "src-1".to_owned(),
                        recipient_subject: "u1".to_owned(),
                        event_key: "welcome".to_owned(),
                        title: "Hi".to_owned(),
                        body: "Welcome".to_owned(),
                        ..NotifyRequest::default()
                    },
                );
            },
            round_trip::<NotifyResult>,
        ),
        row(
            "notification-api POST /v1/notifications/environments/{environmentId}/organisations/{organisationId}/webhooks",
            "/v1/notifications/environments/env-1/organisations/org-1/webhooks",
            |c| {
                let _ = c.custd.create_customer_webhook(
                    "env-1",
                    "org-1",
                    &CreateWebhookRequest {
                        url: "https://example.com/hook".to_owned(),
                        events: vec!["order.created".to_owned()],
                        enabled: None,
                    },
                );
            },
            round_trip::<CreateWebhookResponse>,
        ),
        row(
            "notification-api POST /v1/notifications/environments/{environmentId}/organisations/{organisationId}/webhooks/deliveries/{deliveryId}/replay",
            "/v1/notifications/environments/env-1/organisations/org-1/webhooks/deliveries/del-1/replay",
            |c| {
                let _ = c
                    .custd
                    .replay_customer_webhook_delivery("env-1", "org-1", "del-1");
            },
            round_trip::<WebhookDelivery>,
        ),
        row(
            "notification-api POST /v1/notifications/environments/{environmentId}/organisations/{organisationId}/webhooks/emit",
            "/v1/notifications/environments/env-1/organisations/org-1/webhooks/emit",
            |c| {
                let mut payload = BTreeMap::new();
                payload.insert("id".to_owned(), Value::String("1".to_owned()));
                let _ = c.custd.emit_customer_webhook_event(
                    "env-1",
                    "org-1",
                    &EmitWebhookRequest {
                        event_type: "order.created".to_owned(),
                        payload,
                        event_id: None,
                    },
                );
            },
            round_trip::<EmitWebhookResponse>,
        ),
        row(
            "notification-api PUT /v1/notifications/environments/{environmentId}/preferences/{recipientSubject}",
            "/v1/notifications/environments/env-1/preferences/u1",
            |c| {
                let _ = c.custd.update_notification_preferences(
                    "env-1",
                    "u1",
                    &UpdatePreferencesRequest {
                        quiet_hours_enabled: false,
                        timezone: "UTC".to_owned(),
                        ..UpdatePreferencesRequest::default()
                    },
                );
            },
            round_trip::<NotificationPreferences>,
        ),
        bodiless(
            "processing-api DELETE /api/v1/processing/environments/{environmentId}/organisations/{organisationId}/search/documents/{docId}",
            "/api/v1/processing/environments/env-1/organisations/org-1/search/documents/doc-1",
            |c| {
                let _ = c
                    .custd
                    .delete_processing_search_document("env-1", "org-1", "doc-1");
            },
        ),
        row(
            "processing-api GET /api/v1/processing/environments/{environmentId}/organisations/{organisationId}/imports/{importId}",
            "/api/v1/processing/environments/env-1/organisations/org-1/imports/imp-1?limit=25&offset=1&onlyErrors=true",
            |c| {
                let _ = c.custd.get_processing_csv_import(
                    "env-1",
                    "org-1",
                    "imp-1",
                    Some(25),
                    Some(1),
                    Some(true),
                );
            },
            round_trip::<ImportDetail>,
        ),
        row(
            "processing-api GET /api/v1/processing/environments/{environmentId}/pdf/templates",
            "/api/v1/processing/environments/env-1/pdf/templates?templateKey=invoice",
            |c| {
                let _ = c
                    .custd
                    .list_processing_pdf_templates("env-1", Some("invoice"));
            },
            round_trip::<ListPDFTemplatesResponse>,
        ),
        row(
            "processing-api PATCH /api/v1/processing/environments/{environmentId}/organisations/{organisationId}/imports/{importId}/rows",
            "/api/v1/processing/environments/env-1/organisations/org-1/imports/imp-1/rows",
            |c| {
                let mut vals = BTreeMap::new();
                vals.insert("email".to_owned(), "a@example.com".to_owned());
                let _ = c.custd.patch_processing_csv_import_rows(
                    "env-1",
                    "org-1",
                    "imp-1",
                    &PatchCSVRowsRequest {
                        rows: vec![RowPatch {
                            row_number: 1,
                            values: vals,
                        }],
                    },
                );
            },
            round_trip::<ImportSummary>,
        ),
        row(
            "processing-api POST /api/v1/processing/environments/{environmentId}/organisations/{organisationId}/exports/csv",
            "/api/v1/processing/environments/env-1/organisations/org-1/exports/csv",
            |c| {
                let mut row_map = BTreeMap::new();
                row_map.insert("name".to_owned(), Value::String("Ada".to_owned()));
                let _ = c.custd.export_processing_csv(
                    "env-1",
                    "org-1",
                    &ProcessingCsvExportRequest {
                        filename: None,
                        columns: vec!["name".to_owned()],
                        rows: vec![row_map],
                        neutralize_formulas: true,
                    },
                );
            },
            shape::<String>,
        ),
        row(
            "processing-api POST /api/v1/processing/environments/{environmentId}/organisations/{organisationId}/imports",
            "/api/v1/processing/environments/env-1/organisations/org-1/imports",
            |c| {
                let _ = c.custd.create_processing_csv_import(
                    "env-1",
                    "org-1",
                    &CreateCSVImportRequest {
                        filename: "contacts.csv".to_owned(),
                        csv_content: "email\na@example.com\n".to_owned(),
                        ..CreateCSVImportRequest::default()
                    },
                );
            },
            round_trip::<ImportDetail>,
        ),
        row(
            "processing-api POST /api/v1/processing/environments/{environmentId}/organisations/{organisationId}/imports/{importId}/commit",
            "/api/v1/processing/environments/env-1/organisations/org-1/imports/imp-1/commit",
            |c| {
                let _ = c.custd.commit_processing_csv_import(
                    "env-1",
                    "org-1",
                    "imp-1",
                    &CommitCSVImportRequest::default(),
                );
            },
            round_trip::<CommitResult>,
        ),
        row(
            "processing-api POST /api/v1/processing/environments/{environmentId}/organisations/{organisationId}/imports/{importId}/undo",
            "/api/v1/processing/environments/env-1/organisations/org-1/imports/imp-1/undo",
            |c| {
                let _ = c
                    .custd
                    .undo_processing_csv_import("env-1", "org-1", "imp-1");
            },
            round_trip::<UndoResult>,
        ),
        row(
            "processing-api POST /api/v1/processing/environments/{environmentId}/organisations/{organisationId}/search/query",
            "/api/v1/processing/environments/env-1/organisations/org-1/search/query",
            |c| {
                let _ = c.custd.query_processing_search(
                    "env-1",
                    "org-1",
                    &SearchQueryRequest {
                        query: "invoice".to_owned(),
                        ..SearchQueryRequest::default()
                    },
                );
            },
            round_trip::<QueryResult>,
        ),
        row(
            "processing-api POST /api/v1/processing/environments/{environmentId}/pdf/render",
            "/api/v1/processing/environments/env-1/pdf/render",
            |c| {
                let _ = c.custd.render_processing_pdf(
                    "env-1",
                    &RenderPDFRequest {
                        template_key: "invoice".to_owned(),
                        ..RenderPDFRequest::default()
                    },
                );
            },
            round_trip::<RenderPDFResponse>,
        ),
        row(
            "processing-api POST /api/v1/processing/environments/{environmentId}/pdf/templates",
            "/api/v1/processing/environments/env-1/pdf/templates",
            |c| {
                let _ = c.custd.publish_processing_pdf_template(
                    "env-1",
                    &PublishPDFTemplateRequest {
                        template_key: "invoice".to_owned(),
                        name: "Invoice".to_owned(),
                        html_template: "<h1>Hi</h1>".to_owned(),
                    },
                );
            },
            round_trip::<TemplateRecord>,
        ),
        row(
            "processing-api PUT /api/v1/processing/environments/{environmentId}/organisations/{organisationId}/imports/{importId}/mapping",
            "/api/v1/processing/environments/env-1/organisations/org-1/imports/imp-1/mapping",
            |c| {
                let mut mapping = BTreeMap::new();
                mapping.insert("col".to_owned(), "email".to_owned());
                let _ = c.custd.update_processing_csv_import_mapping(
                    "env-1",
                    "org-1",
                    "imp-1",
                    &UpdateCSVMappingRequest {
                        mapping,
                        schema: vec![],
                    },
                );
            },
            round_trip::<ImportSummary>,
        ),
        row(
            "processing-api PUT /api/v1/processing/environments/{environmentId}/organisations/{organisationId}/search/documents",
            "/api/v1/processing/environments/env-1/organisations/org-1/search/documents",
            |c| {
                let _ = c.custd.index_processing_search_documents(
                    "env-1",
                    "org-1",
                    &IndexSearchDocumentsRequest {
                        documents: vec![Document {
                            doc_id: "doc-1".to_owned(),
                            entity_type: "invoice".to_owned(),
                            title: "Inv".to_owned(),
                            body: "Total".to_owned(),
                            required_permissions: Some(vec![]),
                            metadata: None,
                            updated_at: None,
                        }],
                    },
                );
            },
            round_trip::<IndexSearchDocumentsResponse>,
        ),
    ]
}

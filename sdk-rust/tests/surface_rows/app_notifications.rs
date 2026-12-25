//! Surface conformance rows for environment notifications, captured messages, campaign exports/confirmations,
//! environment runtime, dev helpers, approvals, and sign-in reset.

use custd_sdk::{
    AppAuditEvent, AppAuditEventBatch, AppAuditOutcome, AppNotificationCancelRequest,
    AppNotificationCancelResult, AppNotificationDeliveryStatus, AppNotificationSendRequest,
    AppNotificationSendResult, AppNotificationTemplate, AppNotificationTemplateList,
    AppNotificationTemplatePreviewRequest, AppPrincipalAuthorityDecision,
    AppPrincipalAuthorityRequest, AppSMSProviderView, AppUsageBatch, AppUsageFact, AppWriteResult,
    ApproveMCPApprovalRequest, CampaignConfirmationQueued, CampaignConfirmationRequest,
    CapturedMessage, ClearCapturedMessagesResult, CreateAppNotificationTemplateRequest,
    DevSamplePeopleRequest, DevSamplePeopleResponse, DevSession, DevSessionCreateRequest,
    ListCapturedMessagesChannel, ListCapturedMessagesResponse, MCPApproval, MCPApprovalList,
    MCPApprovalProofStart, RenderedAppNotificationTemplate, SignInResetStart,
    UpsertAppSMSProviderRequest,
};

use super::round_trip;
use crate::{Row, bodiless, row};

pub fn rows() -> Vec<Row> {
    vec![
        row(
            "notification-api POST /v1/notifications/environments/{environmentId}/templates",
            "/v1/notifications/environments/env-1/templates",
            |c| {
                let _ = c.custd.create_app_notification_template(
                    "env-1",
                    &CreateAppNotificationTemplateRequest {
                        template_key: "k".to_owned(),
                        channel: "email".to_owned(),
                        subject_template: Some("s".to_owned()),
                        body_template: "b".to_owned(),
                        html_template: None,
                        declared_variables: vec![],
                    },
                );
            },
            round_trip::<AppNotificationTemplate>,
        ),
        row(
            "notification-api GET /v1/notifications/environments/{environmentId}/templates",
            "/v1/notifications/environments/env-1/templates",
            |c| {
                let _ = c.custd.list_app_notification_templates("env-1");
            },
            round_trip::<AppNotificationTemplateList>,
        ),
        row(
            "notification-api GET /v1/notifications/environments/{environmentId}/templates/{templateKey}",
            "/v1/notifications/environments/env-1/templates/k?version=1",
            |c| {
                let _ = c.custd.get_app_notification_template("env-1", "k", Some(1));
            },
            round_trip::<AppNotificationTemplate>,
        ),
        row(
            "notification-api GET /v1/notifications/environments/{environmentId}/templates/{templateKey}/versions/{version}",
            "/v1/notifications/environments/env-1/templates/k/versions/1",
            |c| {
                let _ = c
                    .custd
                    .get_app_notification_template_version("env-1", "k", 1);
            },
            round_trip::<AppNotificationTemplate>,
        ),
        row(
            "notification-api POST /v1/notifications/environments/{environmentId}/preview",
            "/v1/notifications/environments/env-1/preview",
            |c| {
                let _ = c.custd.preview_app_notification_template(
                    "env-1",
                    &AppNotificationTemplatePreviewRequest::default(),
                );
            },
            round_trip::<RenderedAppNotificationTemplate>,
        ),
        row(
            "notification-api POST /v1/notifications/environments/{environmentId}/templates/{templateKey}/preview",
            "/v1/notifications/environments/env-1/templates/k/preview",
            |c| {
                let _ = c.custd.preview_app_notification_template_by_key(
                    "env-1",
                    "k",
                    &AppNotificationTemplatePreviewRequest::default(),
                );
            },
            round_trip::<RenderedAppNotificationTemplate>,
        ),
        row(
            "notification-api GET /v1/notifications/environments/{environmentId}/sms-provider",
            "/v1/notifications/environments/env-1/sms-provider",
            |c| {
                let _ = c.custd.get_app_sms_provider("env-1");
            },
            round_trip::<AppSMSProviderView>,
        ),
        row(
            "notification-api PUT /v1/notifications/environments/{environmentId}/sms-provider",
            "/v1/notifications/environments/env-1/sms-provider",
            |c| {
                let _ = c.custd.upsert_app_sms_provider(
                    "env-1",
                    &UpsertAppSMSProviderRequest {
                        provider_slug: "bulksms".to_owned(),
                        secret_id: "s-1".to_owned(),
                        ..UpsertAppSMSProviderRequest::default()
                    },
                );
            },
            round_trip::<AppSMSProviderView>,
        ),
        row(
            "notification-api POST /v1/notifications/environments/{environmentId}/send",
            "/v1/notifications/environments/env-1/send",
            |c| {
                let _ = c.custd.send_app_notification(
                    "env-1",
                    &AppNotificationSendRequest {
                        template_key: "k".to_owned(),
                        source_key: "src-1".to_owned(),
                        ..AppNotificationSendRequest::default()
                    },
                );
            },
            round_trip::<AppNotificationSendResult>,
        ),
        row(
            "notification-api POST /v1/notifications/environments/{environmentId}/cancel",
            "/v1/notifications/environments/env-1/cancel",
            |c| {
                let _ = c.custd.cancel_app_notification(
                    "env-1",
                    &AppNotificationCancelRequest {
                        source_key: "src-1".to_owned(),
                    },
                );
            },
            round_trip::<AppNotificationCancelResult>,
        ),
        row(
            "notification-api GET /v1/notifications/environments/{environmentId}/deliveries/{sourceKey}",
            "/v1/notifications/environments/env-1/deliveries/src-1",
            |c| {
                let _ = c.custd.get_app_notification_status("env-1", "src-1");
            },
            round_trip::<AppNotificationDeliveryStatus>,
        ),
        row(
            "notification-api GET /v1/notifications/environments/{environmentId}/captured-messages",
            "/v1/notifications/environments/env-1/captured-messages?channel=email&recipient=a%40example.com&since=2026-12-01T00%3A00%3A00Z&limit=20",
            |c| {
                let _ = c.custd.list_captured_messages(
                    "env-1",
                    Some(ListCapturedMessagesChannel::Email),
                    Some("a@example.com"),
                    Some("2026-12-01T00:00:00Z"),
                    Some(20),
                );
            },
            round_trip::<ListCapturedMessagesResponse>,
        ),
        row(
            "notification-api GET /v1/notifications/environments/{environmentId}/captured-messages/{messageId}",
            "/v1/notifications/environments/env-1/captured-messages/msg-1",
            |c| {
                let _ = c.custd.get_captured_message("env-1", "msg-1");
            },
            round_trip::<CapturedMessage>,
        ),
        row(
            "notification-api DELETE /v1/notifications/environments/{environmentId}/captured-messages",
            "/v1/notifications/environments/env-1/captured-messages",
            |c| {
                let _ = c.custd.clear_captured_messages("env-1");
            },
            round_trip::<ClearCapturedMessagesResult>,
        ),
        bodiless(
            "notification-api GET /api/v1/campaign-email/archives/{companySlug}/export",
            "/api/v1/campaign-email/archives/acme/export?recipient=a%40example.com&deliveryUuid=del-1",
            |c| {
                let _ = c.custd.export_campaign_message_archives(
                    "acme",
                    Some("a@example.com"),
                    Some("del-1"),
                );
            },
        ),
        row(
            "notification-api POST /campaign-email/confirmations/{companySlug}",
            "/campaign-email/confirmations/acme",
            |c| {
                let _ = c.custd.request_campaign_confirmation(
                    "acme",
                    &CampaignConfirmationRequest {
                        email: "a@example.com".to_owned(),
                    },
                );
            },
            round_trip::<CampaignConfirmationQueued>,
        ),
        row(
            "admin-api POST /api/v1/admin/environments/{environmentId}/audit-events",
            "/api/v1/admin/environments/env-1/audit-events",
            |c| {
                let _ = c.custd.record_environment_audit_events(
                    "env-1",
                    &AppAuditEventBatch {
                        events: vec![AppAuditEvent {
                            event_id: "evt-1".to_owned(),
                            action: "task.created".to_owned(),
                            resource_type: "task".to_owned(),
                            outcome: AppAuditOutcome::Success,
                            occurred_at: "2026-12-01T00:00:00Z".to_owned(),
                            resource_id: None,
                        }],
                    },
                );
            },
            round_trip::<AppWriteResult>,
        ),
        row(
            "admin-api POST /api/v1/admin/environments/{environmentId}/usage",
            "/api/v1/admin/environments/env-1/usage",
            |c| {
                let _ = c.custd.record_environment_usage(
                    "env-1",
                    &AppUsageBatch {
                        facts: vec![AppUsageFact {
                            sequence: 1,
                            meter: "tasks".to_owned(),
                            unit: "count".to_owned(),
                            quantity: 1,
                            occurred_at: "2026-12-01T00:00:00Z".to_owned(),
                        }],
                    },
                );
            },
            round_trip::<AppWriteResult>,
        ),
        row(
            "admin-api POST /api/v1/admin/environments/{environmentId}/principal-authority",
            "/api/v1/admin/environments/env-1/principal-authority",
            |c| {
                let _ = c.custd.check_environment_principal_authority(
                    "env-1",
                    &AppPrincipalAuthorityRequest {
                        organisation_id: "o-1".to_owned(),
                        principal_id: "u-1".to_owned(),
                    },
                );
            },
            round_trip::<AppPrincipalAuthorityDecision>,
        ),
        row(
            "admin-api POST /api/v1/admin/environments/{environmentId}/dev-sessions",
            "/api/v1/admin/environments/env-1/dev-sessions",
            |c| {
                let _ = c.custd.create_environment_dev_session(
                    "env-1",
                    &DevSessionCreateRequest {
                        label: Some("local".to_owned()),
                        services: vec!["files".to_owned()],
                        ..DevSessionCreateRequest::default()
                    },
                );
            },
            round_trip::<DevSession>,
        ),
        bodiless(
            "admin-api DELETE /api/v1/admin/environments/{environmentId}/dev-sessions/{clientId}",
            "/api/v1/admin/environments/env-1/dev-sessions/client-1",
            |c| {
                let _ = c.custd.delete_environment_dev_session("env-1", "client-1");
            },
        ),
        row(
            "admin-api POST /api/v1/admin/auth-projects/{projectId}/environments/{environmentId}/dev-sample-people",
            "/api/v1/admin/auth-projects/proj-1/environments/env-1/dev-sample-people",
            |c| {
                let _ = c.custd.seed_auth_project_dev_sample_people(
                    "proj-1",
                    "env-1",
                    &DevSamplePeopleRequest { reset: Some(true) },
                );
            },
            round_trip::<DevSamplePeopleResponse>,
        ),
        row(
            "admin-api POST /api/v1/admin/users/{userUuid}/reset-sign-in",
            "/api/v1/admin/users/user-1/reset-sign-in?companySlug=acme",
            |c| {
                let _ = c.custd.reset_admin_user_sign_in("user-1", Some("acme"));
            },
            round_trip::<SignInResetStart>,
        ),
        row(
            "admin-api GET /api/v1/approvals",
            "/api/v1/approvals",
            |c| {
                let _ = c.custd.list_mcp_approvals();
            },
            round_trip::<MCPApprovalList>,
        ),
        row(
            "admin-api GET /api/v1/approvals/{approvalUuid}",
            "/api/v1/approvals/appr-1",
            |c| {
                let _ = c.custd.get_mcp_approval("appr-1");
            },
            round_trip::<MCPApproval>,
        ),
        row(
            "admin-api POST /api/v1/approvals/{approvalUuid}/approve",
            "/api/v1/approvals/appr-1/approve",
            |c| {
                let _ = c.custd.approve_mcp_approval(
                    "appr-1",
                    &ApproveMCPApprovalRequest {
                        proof: "proof-1".to_owned(),
                    },
                );
            },
            round_trip::<MCPApproval>,
        ),
        row(
            "admin-api POST /api/v1/approvals/{approvalUuid}/proof",
            "/api/v1/approvals/appr-1/proof",
            |c| {
                let _ = c.custd.start_mcp_approval_proof("appr-1");
            },
            round_trip::<MCPApprovalProofStart>,
        ),
        row(
            "admin-api POST /api/v1/approvals/{approvalUuid}/refuse",
            "/api/v1/approvals/appr-1/refuse",
            |c| {
                let _ = c.custd.refuse_mcp_approval("appr-1");
            },
            round_trip::<MCPApproval>,
        ),
    ]
}

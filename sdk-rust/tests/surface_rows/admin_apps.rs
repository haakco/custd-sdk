use custd_sdk::{
    AppAuditEventBatch, AppCreateRequest, AppCreation, AppDeployCredential,
    AppDeployCredentialList, AppListResponse, AppNativeSignInRequest, AppOverview,
    AppPrincipalAuthorityDecision, AppPrincipalAuthorityRequest, AppServerCredential,
    AppServerCredentialList, AppServerCredentialScopeAudit, AppSignInRequest, AppSummary,
    AppUsageBatch, AppWriteResult, CreateEnvironmentServerCredentialRequest,
    EnvironmentServerCredential, EnvironmentServerCredentialList,
    EnvironmentServerCredentialSummary, HostedAppRemovalResult,
    UpdateEnvironmentServerCredentialRequest,
};

use super::{body, round_trip};
use crate::{Row, bodiless, row};

pub fn rows() -> Vec<Row> {
    vec![
        row(
            "admin-api GET /api/v1/admin/apps",
            "/api/v1/admin/apps?after=a-1",
            |c| drop(c.custd.list_apps(Some("a-1"))),
            round_trip::<AppListResponse>,
        ),
        row(
            "admin-api GET /api/v1/admin/apps/{slug}",
            "/api/v1/admin/apps/s-1",
            |c| drop(c.custd.get_app("s-1")),
            round_trip::<AppOverview>,
        ),
        row(
            "admin-api POST /api/v1/admin/apps",
            "/api/v1/admin/apps",
            |c| {
                drop(
                    c.custd
                        .create_app(&body::<AppCreateRequest>(r#"{"name":"x"}"#), "key-0001"),
                )
            },
            round_trip::<AppCreation>,
        ),
        row(
            "admin-api POST /api/v1/admin/apps/{slug}/pause",
            "/api/v1/admin/apps/s-1/pause",
            |c| drop(c.custd.pause_app("s-1", "key-0001")),
            round_trip::<AppSummary>,
        ),
        row(
            "admin-api POST /api/v1/admin/apps/{slug}/resume",
            "/api/v1/admin/apps/s-1/resume",
            |c| drop(c.custd.resume_app("s-1", "key-0001")),
            round_trip::<AppSummary>,
        ),
        row(
            "admin-api POST /api/v1/admin/apps/{slug}/repair",
            "/api/v1/admin/apps/s-1/repair",
            |c| drop(c.custd.repair_app("s-1", "key-0001")),
            round_trip::<AppSummary>,
        ),
        row(
            "admin-api POST /api/v1/admin/apps/{slug}/sign-in",
            "/api/v1/admin/apps/s-1/sign-in",
            |c| {
                drop(c.custd.set_app_sign_in(
                    "s-1",
                    &body::<AppSignInRequest>(r#"{"expectedRevision":1,"mode":"off"}"#),
                    "key-0001",
                ))
            },
            round_trip::<AppSummary>,
        ),
        row(
            "admin-api GET /api/v1/admin/apps/{slug}/deploy-credentials",
            "/api/v1/admin/apps/s-1/deploy-credentials",
            |c| drop(c.custd.list_app_deploy_credentials("s-1")),
            round_trip::<AppDeployCredentialList>,
        ),
        row(
            "admin-api POST /api/v1/admin/apps/{slug}/deploy-credentials",
            "/api/v1/admin/apps/s-1/deploy-credentials",
            |c| drop(c.custd.create_app_deploy_credential("s-1")),
            round_trip::<AppDeployCredential>,
        ),
        bodiless(
            "admin-api DELETE /api/v1/admin/apps/{slug}/deploy-credentials/{clientId}",
            "/api/v1/admin/apps/s-1/deploy-credentials/c-1",
            |c| drop(c.custd.delete_app_deploy_credential("s-1", "c-1")),
        ),
        row(
            "admin-api GET /api/v1/admin/apps/{slug}/purchase-handoff-credentials",
            "/api/v1/admin/apps/s-1/purchase-handoff-credentials",
            |c| drop(c.custd.list_purchase_handoff_credentials("s-1")),
            round_trip::<AppDeployCredentialList>,
        ),
        row(
            "admin-api POST /api/v1/admin/apps/{slug}/purchase-handoff-credentials",
            "/api/v1/admin/apps/s-1/purchase-handoff-credentials",
            |c| drop(c.custd.create_purchase_handoff_credential("s-1")),
            round_trip::<AppDeployCredential>,
        ),
        bodiless(
            "admin-api DELETE /api/v1/admin/apps/{slug}/purchase-handoff-credentials/{clientId}",
            "/api/v1/admin/apps/s-1/purchase-handoff-credentials/c-1",
            |c| drop(c.custd.delete_purchase_handoff_credential("s-1", "c-1")),
        ),
        row(
            "admin-api GET /api/v1/admin/apps/{slug}/server-credentials",
            "/api/v1/admin/apps/s-1/server-credentials",
            |c| drop(c.custd.list_app_server_credentials("s-1")),
            round_trip::<AppServerCredentialList>,
        ),
        row(
            "admin-api POST /api/v1/admin/apps/{slug}/server-credentials",
            "/api/v1/admin/apps/s-1/server-credentials",
            |c| {
                drop(c.custd.create_app_server_credential(
                    "s-1",
                    &body::<CreateEnvironmentServerCredentialRequest>(
                        r#"{"services":["support"]}"#,
                    ),
                ))
            },
            round_trip::<AppServerCredential>,
        ),
        row(
            "admin-api POST /api/v1/admin/apps/{slug}/server-credentials/{clientId}/replace",
            "/api/v1/admin/apps/s-1/server-credentials/c-1/replace",
            |c| drop(c.custd.replace_app_server_credential("s-1", "c-1")),
            round_trip::<EnvironmentServerCredential>,
        ),
        row(
            "admin-api POST /api/v1/admin/environments/{environmentId}/server-credentials/{clientId}/replace",
            "/api/v1/admin/environments/env-1/server-credentials/c-1/replace",
            |c| {
                drop(
                    c.custd
                        .replace_environment_server_credential("env-1", "c-1"),
                )
            },
            round_trip::<EnvironmentServerCredential>,
        ),
        bodiless(
            "admin-api DELETE /api/v1/admin/apps/{slug}/server-credentials/{clientId}",
            "/api/v1/admin/apps/s-1/server-credentials/c-1",
            |c| drop(c.custd.delete_app_server_credential("s-1", "c-1")),
        ),
        row(
            "admin-api POST /api/v1/admin/apps/{slug}/audit-events",
            "/api/v1/admin/apps/s-1/audit-events",
            |c| {
                drop(c.custd.record_app_audit_events(
                    "s-1",
                    &body::<AppAuditEventBatch>(
                        r#"{"events":[{"eventId":"e-1","action":"note.create","resourceType":"note","resourceId":"n-1","outcome":"success","occurredAt":"2026-12-01T00:00:00Z"}]}"#,
                    ),
                ))
            },
            round_trip::<AppWriteResult>,
        ),
        row(
            "admin-api POST /api/v1/admin/apps/{slug}/usage",
            "/api/v1/admin/apps/s-1/usage",
            |c| {
                drop(c.custd.record_app_usage(
                    "s-1",
                    &body::<AppUsageBatch>(
                        r#"{"facts":[{"sequence":1,"meter":"notes","unit":"count","quantity":2,"occurredAt":"2026-12-01T00:00:00Z"}]}"#,
                    ),
                ))
            },
            round_trip::<AppWriteResult>,
        ),
        row(
            "admin-api POST /api/v1/admin/apps/{slug}/principal-authority",
            "/api/v1/admin/apps/s-1/principal-authority",
            |c| {
                drop(c.custd.check_app_principal_authority(
                    "s-1",
                    &body::<AppPrincipalAuthorityRequest>(
                        r#"{"organisationId":"o-1","principalId":"p-1"}"#,
                    ),
                ))
            },
            round_trip::<AppPrincipalAuthorityDecision>,
        ),
        row(
            "admin-api DELETE /api/v1/admin/apps/{slug}/hosting",
            "/api/v1/admin/apps/s-1/hosting",
            |c| drop(c.custd.remove_hosted_app_only("s-1")),
            round_trip::<HostedAppRemovalResult>,
        ),
        row(
            "admin-api POST /api/v1/admin/apps/{slug}/native-sign-in",
            "/api/v1/admin/apps/s-1/native-sign-in",
            |c| {
                drop(c.custd.set_app_native_sign_in(
                    "s-1",
                    &body::<AppNativeSignInRequest>(r#"{"enabled":false,"expectedRevision":1}"#),
                    "key-0001",
                ))
            },
            round_trip::<AppSummary>,
        ),
        row(
            "admin-api PATCH /api/v1/admin/apps/{slug}/server-credentials/{clientId}",
            "/api/v1/admin/apps/s-1/server-credentials/c-1",
            |c| {
                drop(c.custd.update_app_server_credential(
                    "s-1",
                    "c-1",
                    &body::<UpdateEnvironmentServerCredentialRequest>(
                        r#"{"services":["support"]}"#,
                    ),
                ))
            },
            round_trip::<EnvironmentServerCredentialSummary>,
        ),
        row(
            "admin-api GET /api/v1/admin/platform/app-server-credentials/scope-audit",
            "/api/v1/admin/platform/app-server-credentials/scope-audit",
            |c| drop(c.custd.audit_app_server_credential_scopes()),
            round_trip::<AppServerCredentialScopeAudit>,
        ),
        row(
            "admin-api GET /api/v1/admin/environments/{environmentId}/server-credentials",
            "/api/v1/admin/environments/env-1/server-credentials",
            |c| drop(c.custd.list_environment_server_credentials("env-1")),
            round_trip::<EnvironmentServerCredentialList>,
        ),
        row(
            "admin-api POST /api/v1/admin/environments/{environmentId}/server-credentials",
            "/api/v1/admin/environments/env-1/server-credentials",
            |c| {
                drop(c.custd.create_environment_server_credential(
                    "env-1",
                    &body::<CreateEnvironmentServerCredentialRequest>(
                        r#"{"services":["support"]}"#,
                    ),
                ))
            },
            round_trip::<EnvironmentServerCredential>,
        ),
        row(
            "admin-api PATCH /api/v1/admin/environments/{environmentId}/server-credentials/{clientId}",
            "/api/v1/admin/environments/env-1/server-credentials/c-1",
            |c| {
                drop(c.custd.update_environment_server_credential(
                    "env-1",
                    "c-1",
                    &body::<UpdateEnvironmentServerCredentialRequest>(
                        r#"{"services":["support"]}"#,
                    ),
                ))
            },
            round_trip::<EnvironmentServerCredentialSummary>,
        ),
        bodiless(
            "admin-api DELETE /api/v1/admin/environments/{environmentId}/server-credentials/{clientId}",
            "/api/v1/admin/environments/env-1/server-credentials/c-1",
            |c| drop(c.custd.delete_environment_server_credential("env-1", "c-1")),
        ),
    ]
}

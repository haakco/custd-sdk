//! Surface conformance rows for auth takeover routes.

use custd_sdk::{
    AuthProjectAccountWebhook, AuthProjectEnvironmentOrganisation, PrincipalImportRequest,
    PrincipalImportResponse, PrincipalImportRow, UpdateAuthProjectOrganisationRequest,
    UpsertAuthProjectAccountWebhookRequest,
};

use super::round_trip;
use crate::{Row, row};

pub fn rows() -> Vec<Row> {
    vec![
        row(
            "admin-api POST /api/v1/admin/auth-projects/{projectId}/environments/{environmentId}/principals/import",
            "/api/v1/admin/auth-projects/p-1/environments/e-1/principals/import",
            |c| {
                let _ = c.custd.import_application_principals(
                    "p-1",
                    "e-1",
                    &PrincipalImportRequest {
                        rows: vec![PrincipalImportRow {
                            email: "a@example.com".to_owned(),
                            ..PrincipalImportRow::default()
                        }],
                    },
                );
            },
            round_trip::<PrincipalImportResponse>,
        ),
        row(
            "admin-api PATCH /api/v1/admin/auth-projects/{projectId}/environments/{environmentId}/organisations/{organisationId}",
            "/api/v1/admin/auth-projects/p-1/environments/e-1/organisations/o-1",
            |c| {
                let _ = c.custd.update_auth_project_organisation(
                    "p-1",
                    "e-1",
                    "o-1",
                    &UpdateAuthProjectOrganisationRequest {
                        mfa_required: Some(true),
                    },
                );
            },
            round_trip::<AuthProjectEnvironmentOrganisation>,
        ),
        row(
            "admin-api GET /api/v1/admin/auth-projects/{projectId}/environments/{environmentId}/account-webhooks",
            "/api/v1/admin/auth-projects/p-1/environments/e-1/account-webhooks",
            |c| {
                let _ = c.custd.get_auth_project_account_webhook("p-1", "e-1");
            },
            round_trip::<AuthProjectAccountWebhook>,
        ),
        row(
            "admin-api PUT /api/v1/admin/auth-projects/{projectId}/environments/{environmentId}/account-webhooks",
            "/api/v1/admin/auth-projects/p-1/environments/e-1/account-webhooks",
            |c| {
                let _ = c.custd.upsert_auth_project_account_webhook(
                    "p-1",
                    "e-1",
                    &UpsertAuthProjectAccountWebhookRequest {
                        endpoint_url: "https://app.example/hook".to_owned(),
                        enabled: true,
                        event_types: vec!["principal.suspended".to_owned()],
                    },
                );
            },
            round_trip::<AuthProjectAccountWebhook>,
        ),
    ]
}

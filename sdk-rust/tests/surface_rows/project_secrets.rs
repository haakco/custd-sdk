//! Surface conformance rows for write-only project secrets.

use custd_sdk::{
    CreateProjectSecretBindingRequest, DeleteProjectSecretResponse, ProjectSecretBinding,
    ProjectSecretList, ProjectSecretMetadata, PutProjectSecretRequest,
    RevokeProjectSecretBindingResponse,
};

use super::round_trip;
use crate::surface_conformance::{Row, row};

pub fn rows() -> Vec<Row> {
    vec![
        row(
            "project-secrets PUT /api/v1/project-secrets/projects/{projectId}/environments/{envId}/secrets/{name}",
            "/api/v1/project-secrets/projects/p-1/environments/e-1/secrets/k-1?companyId=c-1",
            |c| {
                let _ = c.custd.put_project_secret(
                    "p-1",
                    "e-1",
                    "k-1",
                    Some("c-1"),
                    &PutProjectSecretRequest {
                        company_id: Some("c-1".to_owned()),
                        created_by_subject: None,
                        purpose: "vision".to_owned(),
                        value: "secret".to_owned(),
                    },
                );
            },
            round_trip::<ProjectSecretMetadata>,
        ),
        row(
            "project-secrets GET /api/v1/project-secrets/projects/{projectId}/environments/{envId}/secrets",
            "/api/v1/project-secrets/projects/p-1/environments/e-1/secrets?companyId=c-1",
            |c| {
                let _ = c.custd.list_project_secrets("p-1", "e-1", Some("c-1"));
            },
            round_trip::<ProjectSecretList>,
        ),
        row(
            "project-secrets DELETE /api/v1/project-secrets/projects/{projectId}/environments/{envId}/secrets/{secretId}",
            "/api/v1/project-secrets/projects/p-1/environments/e-1/secrets/s-1?companyId=c-1",
            |c| {
                let _ = c
                    .custd
                    .delete_project_secret("p-1", "e-1", "s-1", Some("c-1"));
            },
            round_trip::<DeleteProjectSecretResponse>,
        ),
        row(
            "project-secrets POST /api/v1/project-secrets/projects/{projectId}/environments/{envId}/secrets/{secretId}/bindings",
            "/api/v1/project-secrets/projects/p-1/environments/e-1/secrets/s-1/bindings?companyId=c-1",
            |c| {
                let _ = c.custd.create_project_secret_binding(
                    "p-1",
                    "e-1",
                    "s-1",
                    Some("c-1"),
                    &CreateProjectSecretBindingRequest {
                        company_id: Some("c-1".to_owned()),
                        consumer_service: "processing-api".to_owned(),
                        scope_ref: "vision".to_owned(),
                    },
                );
            },
            round_trip::<ProjectSecretBinding>,
        ),
        row(
            "project-secrets DELETE /api/v1/project-secrets/projects/{projectId}/environments/{envId}/secrets/{secretId}/bindings/{bindingId}",
            "/api/v1/project-secrets/projects/p-1/environments/e-1/secrets/s-1/bindings/b-1?companyId=c-1",
            |c| {
                let _ =
                    c.custd
                        .revoke_project_secret_binding("p-1", "e-1", "s-1", "b-1", Some("c-1"));
            },
            round_trip::<RevokeProjectSecretBindingResponse>,
        ),
    ]
}

use custd_sdk::{
    AuthProjectClientRelease, AuthProjectClientReleaseList, AuthProjectClientReleaseUploadedFile,
    AuthProjectCreateClientReleaseRequest, ClientReleaseFileTarget,
};

use super::{body, round_trip};
use crate::surface_conformance::{Row, row};

pub fn rows() -> Vec<Row> {
    vec![
        row(
            "admin-api GET /api/v1/admin/auth-projects/{projectId}/environments/{environmentId}/client-releases",
            "/api/v1/admin/auth-projects/p-1/environments/e-1/client-releases?limit=7",
            |c| {
                drop(
                    c.custd
                        .list_auth_project_client_releases("p-1", "e-1", Some(7)),
                )
            },
            round_trip::<AuthProjectClientReleaseList>,
        ),
        row(
            "admin-api POST /api/v1/admin/auth-projects/{projectId}/environments/{environmentId}/client-releases",
            "/api/v1/admin/auth-projects/p-1/environments/e-1/client-releases",
            |c| {
                drop(c.custd.create_auth_project_client_release(
                    "p-1",
                    "e-1",
                    &body::<AuthProjectCreateClientReleaseRequest>(
                        r#"{"version":"1.0.0","files":[]}"#,
                    ),
                ))
            },
            round_trip::<AuthProjectClientRelease>,
        ),
        row(
            "admin-api POST /api/v1/admin/auth-projects/{projectId}/environments/{environmentId}/client-releases/{releaseId}/files/{os}/{arch}/{name}",
            "/api/v1/admin/auth-projects/p-1/environments/e-1/client-releases/r-1/files/linux/amd64/app",
            |c| {
                drop(c.custd.upload_auth_project_client_release_file(
                    "p-1",
                    "e-1",
                    "r-1",
                    ClientReleaseFileTarget {
                        os: "linux",
                        arch: "amd64",
                        name: "app",
                    },
                    b"bytes",
                ))
            },
            round_trip::<AuthProjectClientReleaseUploadedFile>,
        ),
        row(
            "admin-api POST /api/v1/admin/auth-projects/{projectId}/environments/{environmentId}/client-releases/{releaseId}/verify",
            "/api/v1/admin/auth-projects/p-1/environments/e-1/client-releases/r-1/verify",
            |c| {
                drop(
                    c.custd
                        .verify_auth_project_client_release("p-1", "e-1", "r-1"),
                )
            },
            round_trip::<AuthProjectClientRelease>,
        ),
        row(
            "admin-api POST /api/v1/admin/auth-projects/{projectId}/environments/{environmentId}/client-releases/{releaseId}/withdraw",
            "/api/v1/admin/auth-projects/p-1/environments/e-1/client-releases/r-1/withdraw",
            |c| {
                drop(
                    c.custd
                        .withdraw_auth_project_client_release("p-1", "e-1", "r-1"),
                )
            },
            round_trip::<AuthProjectClientRelease>,
        ),
    ]
}

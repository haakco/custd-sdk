//! An auth environment's downloadable client releases (Admin API): create from a manifest,
//! upload files, verify, withdraw and list. Only verified releases are served, and only the
//! newest verified one is current.
//!
//! Request and response shapes follow the admin-api OpenAPI document.

use serde::{Deserialize, Serialize};

use crate::Result;
use crate::api_path::{NO_BODY, api_path};
use crate::client::CustdClient;
use crate::measurement::null_as_empty;
use crate::transport::{Method, percent_encode};

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AuthProjectClientReleaseList {
    #[serde(default, deserialize_with = "null_as_empty")]
    pub releases: Vec<AuthProjectClientReleaseSummary>,
}

/// Create a pending downloadable client release from its manifest. The server assigns the id
/// and creation time; files are stored against the manifest before verification.
#[derive(Debug, Clone, PartialEq, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AuthProjectCreateClientReleaseRequest {
    #[serde(default, deserialize_with = "null_as_empty")]
    pub files: Vec<AuthProjectClientReleaseFile>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub minimum_version: Option<String>,
    pub version: String,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AuthProjectClientRelease {
    pub created_at: String,
    #[serde(default, deserialize_with = "null_as_empty")]
    pub file_count: i64,
    pub manifest: AuthProjectClientReleaseManifest,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub minimum_version: Option<String>,
    pub release_id: String,
    pub state: AuthProjectClientReleaseState,
    pub total_bytes: i64,
    pub version: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub verified_at: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub withdrawn_at: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AuthProjectClientReleaseSummary {
    pub created_at: String,
    #[serde(default, deserialize_with = "null_as_empty")]
    pub file_count: i64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub minimum_version: Option<String>,
    pub release_id: String,
    pub state: AuthProjectClientReleaseState,
    pub total_bytes: i64,
    pub version: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub verified_at: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub withdrawn_at: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AuthProjectClientReleaseManifest {
    pub created_at: String,
    #[serde(default, deserialize_with = "null_as_empty")]
    pub files: Vec<AuthProjectClientReleaseFile>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub minimum_version: Option<String>,
    pub release_id: String,
    pub release_version: String,
    pub schema: i64,
}

/// One downloadable artifact of a client release, addressed by its operating system and
/// architecture. Bytes whose size or sha256 differ from the manifest are refused at upload.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AuthProjectClientReleaseFile {
    pub arch: String,
    pub name: String,
    pub os: String,
    pub sha256: String,
    pub size: i64,
}

/// The receipt for one stored client-release file.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AuthProjectClientReleaseUploadedFile {
    pub arch: String,
    pub name: String,
    pub os: String,
    pub sha256: String,
    pub size: i64,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum AuthProjectClientReleaseState {
    #[serde(rename = "pending")]
    Pending,
    #[serde(rename = "verified")]
    Verified,
    #[serde(rename = "withdrawn")]
    Withdrawn,
}

impl AuthProjectClientReleaseState {
    /// The wire value.
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Pending => "pending",
            Self::Verified => "verified",
            Self::Withdrawn => "withdrawn",
        }
    }
}

impl CustdClient {
    /// List the environment's client releases, newest first.
    pub fn list_auth_project_client_releases(
        &self,
        project_id: &str,
        environment_id: &str,
        limit: Option<i64>,
    ) -> Result<AuthProjectClientReleaseList> {
        let path = api_path(
            format!(
                "/api/v1/admin/auth-projects/{}/environments/{}/client-releases",
                percent_encode(project_id),
                percent_encode(environment_id)
            ),
            &[("limit", limit.map(|v| v.to_string()))],
            None,
        );
        self.call(Method::Get, &path, NO_BODY)
    }

    /// Create a pending client release from its manifest.
    pub fn create_auth_project_client_release(
        &self,
        project_id: &str,
        environment_id: &str,
        request: &AuthProjectCreateClientReleaseRequest,
    ) -> Result<AuthProjectClientRelease> {
        let path = api_path(
            format!(
                "/api/v1/admin/auth-projects/{}/environments/{}/client-releases",
                percent_encode(project_id),
                percent_encode(environment_id)
            ),
            &[],
            None,
        );
        self.call(Method::Post, &path, Some(request))
    }

    /// Read every file back and mark the release verified when all match the manifest.
    pub fn verify_auth_project_client_release(
        &self,
        project_id: &str,
        environment_id: &str,
        release_id: &str,
    ) -> Result<AuthProjectClientRelease> {
        let path = api_path(
            format!(
                "/api/v1/admin/auth-projects/{}/environments/{}/client-releases/{}/verify",
                percent_encode(project_id),
                percent_encode(environment_id),
                percent_encode(release_id)
            ),
            &[],
            None,
        );
        self.call(Method::Post, &path, NO_BODY)
    }

    /// Stop offering a withdrawn release; latest falls back to the newest good version.
    pub fn withdraw_auth_project_client_release(
        &self,
        project_id: &str,
        environment_id: &str,
        release_id: &str,
    ) -> Result<AuthProjectClientRelease> {
        let path = api_path(
            format!(
                "/api/v1/admin/auth-projects/{}/environments/{}/client-releases/{}/withdraw",
                percent_encode(project_id),
                percent_encode(environment_id),
                percent_encode(release_id)
            ),
            &[],
            None,
        );
        self.call(Method::Post, &path, NO_BODY)
    }
}

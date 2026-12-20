//! Write-only project environment secret catalogue and consumer binding management
//! (`/api/v1/project-secrets/...`). Responses never contain secret plaintext.

use std::fmt;

use serde::{Deserialize, Serialize};

use crate::Result;
use crate::api_path::{NO_BODY, api_path};
use crate::client::CustdClient;
use crate::measurement::null_as_empty;
use crate::transport::{Method, percent_encode};

/// Request creating or rotating a write-only project secret. `value` is redacted in `Debug`.
#[derive(Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PutProjectSecretRequest {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub company_id: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub created_by_subject: Option<String>,
    pub purpose: String,
    pub value: String,
}

impl fmt::Debug for PutProjectSecretRequest {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.debug_struct("PutProjectSecretRequest")
            .field("company_id", &self.company_id)
            .field("created_by_subject", &self.created_by_subject)
            .field("purpose", &self.purpose)
            .field("value", &"<redacted>")
            .finish()
    }
}

/// Binding connecting a project secret to a consumer service and scope reference.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProjectSecretBinding {
    pub binding_id: String,
    pub secret_id: String,
    pub company_id: String,
    pub project_id: String,
    pub environment_id: String,
    pub consumer_service: String,
    pub scope_ref: String,
    pub created_at: String,
}

/// Redacted metadata for a write-only project secret.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProjectSecretMetadata {
    pub secret_id: String,
    pub company_id: String,
    pub project_id: String,
    pub environment_id: String,
    pub name: String,
    pub purpose: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub current_version_id: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub current_version_number: Option<i64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub key_id: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub byte_size: Option<i64>,
    pub created_at: String,
    pub updated_at: String,
    #[serde(default, deserialize_with = "null_as_empty")]
    pub bindings: Vec<ProjectSecretBinding>,
}

/// Redacted secret metadata entries for a project environment.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProjectSecretList {
    #[serde(default, deserialize_with = "null_as_empty")]
    pub secrets: Vec<ProjectSecretMetadata>,
}

/// Receipt returned after deleting a project secret and erasing its encrypted objects.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DeleteProjectSecretResponse {
    pub deleted: bool,
    pub secret_id: String,
    pub deleted_objects: i64,
}

/// Request binding a consumer service and scope reference to a project secret.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreateProjectSecretBindingRequest {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub company_id: Option<String>,
    pub consumer_service: String,
    pub scope_ref: String,
}

/// Receipt returned after revoking a project secret binding.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RevokeProjectSecretBindingResponse {
    pub revoked: bool,
    pub binding_id: String,
}

fn secret_path(base: String, company_id: Option<&str>) -> String {
    api_path(base, &[("companyId", company_id.map(str::to_owned))], None)
}

impl CustdClient {
    /// Creates or rotates a write-only project secret.
    pub fn put_project_secret(
        &self,
        project_id: &str,
        env_id: &str,
        name: &str,
        company_id: Option<&str>,
        request: &PutProjectSecretRequest,
    ) -> Result<ProjectSecretMetadata> {
        let path = secret_path(
            format!(
                "/api/v1/project-secrets/projects/{}/environments/{}/secrets/{}",
                percent_encode(project_id),
                percent_encode(env_id),
                percent_encode(name)
            ),
            company_id,
        );
        self.call(Method::Put, &path, Some(request))
    }

    /// Lists redacted metadata for all secrets in a project environment.
    pub fn list_project_secrets(
        &self,
        project_id: &str,
        env_id: &str,
        company_id: Option<&str>,
    ) -> Result<ProjectSecretList> {
        let path = secret_path(
            format!(
                "/api/v1/project-secrets/projects/{}/environments/{}/secrets",
                percent_encode(project_id),
                percent_encode(env_id)
            ),
            company_id,
        );
        self.call(Method::Get, &path, NO_BODY)
    }

    /// Deletes a project secret and erases its encrypted objects.
    pub fn delete_project_secret(
        &self,
        project_id: &str,
        env_id: &str,
        secret_id: &str,
        company_id: Option<&str>,
    ) -> Result<DeleteProjectSecretResponse> {
        let path = secret_path(
            format!(
                "/api/v1/project-secrets/projects/{}/environments/{}/secrets/{}",
                percent_encode(project_id),
                percent_encode(env_id),
                percent_encode(secret_id)
            ),
            company_id,
        );
        self.call(Method::Delete, &path, NO_BODY)
    }

    /// Binds a consumer service and scope reference to a project secret.
    pub fn create_project_secret_binding(
        &self,
        project_id: &str,
        env_id: &str,
        secret_id: &str,
        company_id: Option<&str>,
        request: &CreateProjectSecretBindingRequest,
    ) -> Result<ProjectSecretBinding> {
        let path = secret_path(
            format!(
                "/api/v1/project-secrets/projects/{}/environments/{}/secrets/{}/bindings",
                percent_encode(project_id),
                percent_encode(env_id),
                percent_encode(secret_id)
            ),
            company_id,
        );
        self.call(Method::Post, &path, Some(request))
    }

    /// Revokes a consumer binding from a project secret.
    pub fn revoke_project_secret_binding(
        &self,
        project_id: &str,
        env_id: &str,
        secret_id: &str,
        binding_id: &str,
        company_id: Option<&str>,
    ) -> Result<RevokeProjectSecretBindingResponse> {
        let path = secret_path(
            format!(
                "/api/v1/project-secrets/projects/{}/environments/{}/secrets/{}/bindings/{}",
                percent_encode(project_id),
                percent_encode(env_id),
                percent_encode(secret_id),
                percent_encode(binding_id)
            ),
            company_id,
        );
        self.call(Method::Delete, &path, NO_BODY)
    }
}

//! An auth environment's sign-in domain and brand logo (Admin API).
//!
//! Request and response shapes follow the admin-api OpenAPI document.

use serde::{Deserialize, Serialize};

use crate::Result;
use crate::api_path::{NO_BODY, api_path};
use crate::client::CustdClient;
use crate::transport::{Method, percent_encode};

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AuthDomainBinding {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub certificate_expires_at: Option<String>,
    pub created_at: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub dns_target: Option<String>,
    pub environment_id: String,
    pub host: String,
    pub images: AuthDomainImages,
    pub intent_revision: i64,
    pub issuer: String,
    pub lifecycle: AuthDomainBindingLifecycle,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub observed_at: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub slot_ref: Option<String>,
    pub status: AuthDomainBindingStatus,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AuthDomainImages {
    pub convergence: AuthDomainImagesConvergence,
    pub expected: AuthDomainImageSet,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub r#override: Option<AuthDomainImageOverrideStatus>,
    pub running: AuthDomainImageSet,
    pub source: AuthDomainImagesSource,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AuthDomainImageSet {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub gateway: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub hydra: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AuthDomainImageOverrideStatus {
    pub actor_kind: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub actor_subject: Option<String>,
    pub component: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub ended_at: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub ended_by: Option<String>,
    pub expires_at: String,
    pub image_digest: String,
    pub incident_reference: String,
    pub receipt_id: String,
    pub set_at: String,
    pub state: String,
}

/// Reserve `host`; a proven company domain of the same company (the domain itself or a parent of
/// it) must cover it.
#[derive(Debug, Clone, PartialEq, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AuthDomainBindRequest {
    pub host: String,
}

/// Reserve a platform-generated issuer hostname (`<label>.auth.custd.com`).
#[derive(Debug, Clone, PartialEq, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AuthDomainMintRequest {
    pub label: String,
}

#[derive(Debug, Clone, PartialEq, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AuthDomainImageOverrideSetRequest {
    pub component: String,
    pub expires_at: String,
    pub image_digest: String,
    pub incident_reference: String,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AuthProjectBrandLogo {
    pub byte_size: i64,
    pub content_type: String,
    pub height: i64,
    pub updated_at: String,
    pub width: i64,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum AuthDomainBindingLifecycle {
    #[serde(rename = "unclaimed")]
    Unclaimed,
    #[serde(rename = "admitted")]
    Admitted,
    #[serde(rename = "paused")]
    Paused,
    #[serde(rename = "retiring")]
    Retiring,
    #[serde(rename = "retired")]
    Retired,
    /// A value this SDK version does not know: a newer Custd added it.
    #[serde(other, rename = "unknown")]
    Unknown,
}

impl AuthDomainBindingLifecycle {
    /// The wire value.
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Unclaimed => "unclaimed",
            Self::Admitted => "admitted",
            Self::Paused => "paused",
            Self::Retiring => "retiring",
            Self::Retired => "retired",
            Self::Unknown => "unknown",
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum AuthDomainBindingStatus {
    #[serde(rename = "pending")]
    Pending,
    #[serde(rename = "active")]
    Active,
    #[serde(rename = "proof-withdrawn")]
    ProofWithdrawn,
    #[serde(rename = "disabled")]
    Disabled,
    #[serde(rename = "releasing")]
    Releasing,
    /// The sign-in domain's CNAME was removed, so sign-in on it is paused; it resumes on its own
    /// when the CNAME returns.
    #[serde(rename = "dns-removed")]
    DnsRemoved,
    /// A value this SDK version does not know: a newer Custd added it.
    #[serde(other, rename = "unknown")]
    Unknown,
}

impl AuthDomainBindingStatus {
    /// The wire value.
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Pending => "pending",
            Self::Active => "active",
            Self::ProofWithdrawn => "proof-withdrawn",
            Self::Disabled => "disabled",
            Self::Releasing => "releasing",
            Self::DnsRemoved => "dns-removed",
            Self::Unknown => "unknown",
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum AuthDomainImagesConvergence {
    #[serde(rename = "converged")]
    Converged,
    #[serde(rename = "drifted")]
    Drifted,
    #[serde(rename = "not-running")]
    NotRunning,
    #[serde(rename = "unverified")]
    Unverified,
    #[serde(rename = "rolling-out")]
    RollingOut,
    /// A value this SDK version does not know: a newer Custd added it.
    #[serde(other, rename = "unknown")]
    Unknown,
}

impl AuthDomainImagesConvergence {
    /// The wire value.
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Converged => "converged",
            Self::Drifted => "drifted",
            Self::NotRunning => "not-running",
            Self::Unverified => "unverified",
            Self::RollingOut => "rolling-out",
            Self::Unknown => "unknown",
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum AuthDomainImagesSource {
    #[serde(rename = "release-default")]
    ReleaseDefault,
    #[serde(rename = "override")]
    Override,
    #[serde(rename = "undeclared")]
    Undeclared,
    /// A value this SDK version does not know: a newer Custd added it.
    #[serde(other, rename = "unknown")]
    Unknown,
}

impl AuthDomainImagesSource {
    /// The wire value.
    pub fn as_str(self) -> &'static str {
        match self {
            Self::ReleaseDefault => "release-default",
            Self::Override => "override",
            Self::Undeclared => "undeclared",
            Self::Unknown => "unknown",
        }
    }
}

impl CustdClient {
    /// Read the environment's authentication domain.
    pub fn get_auth_project_domain(
        &self,
        project_id: &str,
        environment_id: &str,
    ) -> Result<AuthDomainBinding> {
        let path = api_path(
            format!(
                "/api/v1/admin/auth-projects/{}/environments/{}/domain",
                percent_encode(project_id),
                percent_encode(environment_id)
            ),
            &[],
            None,
        );
        self.call(Method::Get, &path, NO_BODY)
    }

    /// Reserve a hostname a proven company domain covers for the environment. An uncovered host
    /// is refused with 422 `auth_domain_unverified`.
    pub fn bind_auth_project_domain(
        &self,
        project_id: &str,
        environment_id: &str,
        request: &AuthDomainBindRequest,
    ) -> Result<AuthDomainBinding> {
        let path = api_path(
            format!(
                "/api/v1/admin/auth-projects/{}/environments/{}/domain",
                percent_encode(project_id),
                percent_encode(environment_id)
            ),
            &[],
            None,
        );
        self.call(Method::Put, &path, Some(request))
    }

    /// Admit the environment's reserved realm into installed capacity.
    pub fn admit_auth_project_domain(
        &self,
        project_id: &str,
        environment_id: &str,
    ) -> Result<AuthDomainBinding> {
        let path = api_path(
            format!(
                "/api/v1/admin/auth-projects/{}/environments/{}/domain/admit",
                percent_encode(project_id),
                percent_encode(environment_id)
            ),
            &[],
            None,
        );
        self.call(Method::Post, &path, NO_BODY)
    }

    /// Disable the authentication domain.
    pub fn disable_auth_project_domain(
        &self,
        project_id: &str,
        environment_id: &str,
    ) -> Result<AuthDomainBinding> {
        let path = api_path(
            format!(
                "/api/v1/admin/auth-projects/{}/environments/{}/domain/disable",
                percent_encode(project_id),
                percent_encode(environment_id)
            ),
            &[],
            None,
        );
        self.call(Method::Post, &path, NO_BODY)
    }

    /// Reserve a platform-generated issuer hostname (`<label>.auth.custd.com`) for an installed environment.
    pub fn mint_auth_project_domain(
        &self,
        project_id: &str,
        environment_id: &str,
        request: &AuthDomainMintRequest,
    ) -> Result<AuthDomainBinding> {
        let path = api_path(
            format!(
                "/api/v1/admin/auth-projects/{}/environments/{}/domain/mint",
                percent_encode(project_id),
                percent_encode(environment_id)
            ),
            &[],
            None,
        );
        self.call(Method::Post, &path, Some(request))
    }

    /// Release the authentication domain.
    pub fn release_auth_project_domain(
        &self,
        project_id: &str,
        environment_id: &str,
    ) -> Result<AuthDomainBinding> {
        let path = api_path(
            format!(
                "/api/v1/admin/auth-projects/{}/environments/{}/domain/release",
                percent_encode(project_id),
                percent_encode(environment_id)
            ),
            &[],
            None,
        );
        self.call(Method::Post, &path, NO_BODY)
    }

    /// Retry authentication domain provisioning.
    pub fn retry_auth_project_domain(
        &self,
        project_id: &str,
        environment_id: &str,
    ) -> Result<AuthDomainBinding> {
        let path = api_path(
            format!(
                "/api/v1/admin/auth-projects/{}/environments/{}/domain/retry",
                percent_encode(project_id),
                percent_encode(environment_id)
            ),
            &[],
            None,
        );
        self.call(Method::Post, &path, NO_BODY)
    }

    /// Pin one realm component to an exact incident image identity.
    pub fn set_auth_project_domain_image_override(
        &self,
        project_id: &str,
        environment_id: &str,
        request: &AuthDomainImageOverrideSetRequest,
    ) -> Result<AuthDomainBinding> {
        let path = api_path(
            format!(
                "/api/v1/admin/auth-projects/{}/environments/{}/domain/image-override",
                percent_encode(project_id),
                percent_encode(environment_id)
            ),
            &[],
            None,
        );
        self.call(Method::Put, &path, Some(request))
    }

    /// End the realm's incident image override.
    pub fn clear_auth_project_domain_image_override(
        &self,
        project_id: &str,
        environment_id: &str,
    ) -> Result<AuthDomainBinding> {
        let path = api_path(
            format!(
                "/api/v1/admin/auth-projects/{}/environments/{}/domain/image-override",
                percent_encode(project_id),
                percent_encode(environment_id)
            ),
            &[],
            None,
        );
        self.call(Method::Delete, &path, NO_BODY)
    }

    /// Remove the realm's brand logo.
    pub fn clear_auth_project_brand_logo(
        &self,
        project_id: &str,
        environment_id: &str,
    ) -> Result<()> {
        let path = api_path(
            format!(
                "/api/v1/admin/auth-projects/{}/environments/{}/brand/logo",
                percent_encode(project_id),
                percent_encode(environment_id)
            ),
            &[],
            None,
        );
        self.call(Method::Delete, &path, NO_BODY)
    }

    /// Remove the realm's favicon.
    pub fn clear_auth_project_brand_favicon(
        &self,
        project_id: &str,
        environment_id: &str,
    ) -> Result<()> {
        let path = api_path(
            format!(
                "/api/v1/admin/auth-projects/{}/environments/{}/brand/favicon",
                percent_encode(project_id),
                percent_encode(environment_id)
            ),
            &[],
            None,
        );
        self.call(Method::Delete, &path, NO_BODY)
    }
}

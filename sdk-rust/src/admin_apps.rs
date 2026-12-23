//! Hosted applications (Admin API): create, read, pause, resume, repair, sign-in, deploy
//! credentials, and an app server's own audit events and usage.
//!
//! Request and response shapes follow the admin-api OpenAPI document.

use std::fmt;

use serde::{Deserialize, Serialize};

use crate::Result;
use crate::api_path::{NO_BODY, api_path};
use crate::client::{CustdClient, IDEMPOTENCY_KEY};
use crate::measurement::null_as_empty;
use crate::support_desk::{
    CreateEnvironmentServerCredentialRequest, EnvironmentServerCredential,
    EnvironmentServerCredentialList, EnvironmentServerCredentialSummary,
    UpdateEnvironmentServerCredentialRequest,
};
use crate::transport::{Method, percent_encode};

/// A usage batch that would register a meter past the app's 32; nothing in it is stored (409).
pub const APP_USAGE_METER_LIMIT_CODE: &str = "app_usage_meter_limit";
/// A server credential past the app's limit (409).
pub const APP_SERVER_CREDENTIAL_LIMIT_CODE: &str = "app_server_credential_limit";
/// A replayed audit event id with other content; the batch is rolled back (409).
pub const APP_AUDIT_REPLAY_CHANGED_CODE: &str = "app_audit_replay_changed";

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppListResponse {
    #[serde(default, deserialize_with = "null_as_empty")]
    pub apps: Vec<AppSummary>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub next_after: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppSummary {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub active_release_id: Option<String>,
    pub app_id: String,
    pub environment_id: String,
    pub host: String,
    pub name: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub reason: Option<AppReason>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub serving_since: Option<String>,
    pub sign_in: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub site_uuid: Option<String>,
    pub slug: String,
    pub status: AppSummaryStatus,
    pub url: String,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppReason {
    pub code: String,
    pub message: String,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppOverview {
    pub app: AppSummary,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub latest_release: Option<AppReleaseSummary>,
    pub owner_links: i64,
    pub release_count: i64,
    pub share_links: i64,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppReleaseSummary {
    pub active: bool,
    pub created_at: String,
    pub file_count: i64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub label: Option<String>,
    pub release_id: String,
    pub state: AppReleaseSummaryState,
    pub total_bytes: i64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub verified_at: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppCreateRequest {
    pub name: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub sign_in: Option<bool>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppCreation {
    pub app: AppSummary,
    pub replayed: bool,
    pub traffic_reporting: String,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppSignInRequest {
    pub expected_revision: i64,
    pub mode: AppSignInRequestMode,
}

/// Declare or remove an app's native sign-in client: its second public client for desktop
/// and CLI clients. Enabled needs hosted web sign-in on.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppNativeSignInRequest {
    pub enabled: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub custom_scheme: Option<String>,
    pub expected_revision: i64,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppDeployCredentialList {
    #[serde(default, deserialize_with = "null_as_empty")]
    pub credentials: Vec<AppDeployCredentialSummary>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppDeployCredentialSummary {
    pub client_id: String,
    pub created_at: String,
}

/// A new credential; `client_secret` is in this response only.
#[derive(Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppDeployCredential {
    pub app: String,
    pub client_id: String,
    pub client_secret: String,
    pub scope: String,
}

impl fmt::Debug for AppDeployCredential {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.debug_struct("AppDeployCredential")
            .field("app", &self.app)
            .field("client_id", &self.client_id)
            .field("client_secret", &"<redacted>")
            .field("scope", &self.scope)
            .finish()
    }
}

/// What removing only an app's hosting removed and kept.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HostedAppRemovalResult {
    pub environment_id: String,
    pub environment_kept: bool,
    pub credentials_kept: bool,
    pub files_kept: bool,
    pub releases_purged: i64,
    pub site_removed: bool,
}

/// The app server credentials whose scopes are wrong, across every tenant.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppServerCredentialScopeAudit {
    pub total_checked: i64,
    pub problem_count: i64,
    #[serde(default, deserialize_with = "null_as_empty")]
    pub problems: Vec<AppServerCredentialScopeAuditItem>,
}

/// One app server credential whose scopes are wrong.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppServerCredentialScopeAuditItem {
    pub client_id: String,
    pub company_slug: String,
    pub project_id: String,
    pub environment_id: String,
    pub app_slug: String,
    #[serde(default, deserialize_with = "null_as_empty")]
    pub scopes: Vec<String>,
    pub issue: String,
}

/// One finished action an app records. `event_id` is the app's own UUID for
/// it; sending it again is a duplicate. `action` and `resource_type` are
/// lowercase dot-separated names, stored as `app.<name>`. `resource_id` is an
/// id, never content or personal data.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppAuditEvent {
    pub event_id: String,
    pub action: String,
    pub resource_type: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub resource_id: Option<String>,
    pub outcome: AppAuditOutcome,
    /// RFC 3339 time the action finished.
    pub occurred_at: String,
}

/// 1 to 100 audit events.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppAuditEventBatch {
    pub events: Vec<AppAuditEvent>,
}

/// One usage quantity an app measured. `sequence` is the app's own increasing
/// id for it, such as its outbox row id; sending it again with the same values
/// is a duplicate. The meter is shown as `app.<slug>.<meter>` and keeps the
/// unit of its first fact.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppUsageFact {
    pub sequence: i64,
    pub meter: String,
    pub unit: String,
    pub quantity: i64,
    /// RFC 3339 time the quantity was measured.
    pub occurred_at: String,
}

/// 1 to 200 usage facts.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppUsageBatch {
    pub facts: Vec<AppUsageFact>,
}

/// What one app write recorded and what Custd already had.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppWriteResult {
    pub recorded: i64,
    pub duplicates: i64,
}

/// A principal an app stored, such as a connector grant's owner. It carries no
/// token of theirs.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppPrincipalAuthorityRequest {
    pub organisation_id: String,
    pub principal_id: String,
}

/// Custd's current answer. A refusal has `authorized` false and one reason:
/// `not_member`, `suspended`, `app_access_revoked` or `unknown_principal`.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppPrincipalAuthorityDecision {
    pub authorized: bool,
    pub reason: String,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum AppSummaryStatus {
    #[serde(rename = "needs_attention")]
    NeedsAttention,
    #[serde(rename = "removal_unfinished")]
    RemovalUnfinished,
    #[serde(rename = "live")]
    Live,
    #[serde(rename = "not_deployed")]
    NotDeployed,
    #[serde(rename = "paused")]
    Paused,
    #[serde(rename = "offboarded")]
    Offboarded,
}

impl AppSummaryStatus {
    /// The wire value.
    pub fn as_str(self) -> &'static str {
        match self {
            Self::NeedsAttention => "needs_attention",
            Self::RemovalUnfinished => "removal_unfinished",
            Self::Live => "live",
            Self::NotDeployed => "not_deployed",
            Self::Paused => "paused",
            Self::Offboarded => "offboarded",
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum AppReleaseSummaryState {
    #[serde(rename = "pending")]
    Pending,
    #[serde(rename = "verified")]
    Verified,
}

impl AppReleaseSummaryState {
    /// The wire value.
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Pending => "pending",
            Self::Verified => "verified",
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum AppSignInRequestMode {
    #[serde(rename = "off")]
    Off,
    #[serde(rename = "invite_only")]
    InviteOnly,
    #[serde(rename = "open")]
    Open,
}

impl AppSignInRequestMode {
    /// The wire value.
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Off => "off",
            Self::InviteOnly => "invite_only",
            Self::Open => "open",
        }
    }
}

/// How an app's recorded action finished.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum AppAuditOutcome {
    #[serde(rename = "success")]
    Success,
    #[serde(rename = "failure")]
    Failure,
    #[serde(rename = "denied")]
    Denied,
}

impl AppAuditOutcome {
    /// The wire value.
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Success => "success",
            Self::Failure => "failure",
            Self::Denied => "denied",
        }
    }
}

impl CustdClient {
    /// List apps with one status each.
    pub fn list_apps(&self, after: Option<&str>) -> Result<AppListResponse> {
        let path = api_path(
            "/api/v1/admin/apps".to_owned(),
            &[("after", after.map(str::to_owned))],
            None,
        );
        self.call(Method::Get, &path, NO_BODY)
    }

    /// Read one app.
    pub fn get_app(&self, slug: &str) -> Result<AppOverview> {
        let path = api_path(
            format!("/api/v1/admin/apps/{}", percent_encode(slug)),
            &[],
            None,
        );
        self.call(Method::Get, &path, NO_BODY)
    }

    /// Create an app from its name.
    pub fn create_app(
        &self,
        request: &AppCreateRequest,
        idempotency_key: &str,
    ) -> Result<AppCreation> {
        let path = api_path("/api/v1/admin/apps".to_owned(), &[], None);
        self.call_with_headers(
            Method::Post,
            &path,
            &[(IDEMPOTENCY_KEY, idempotency_key)],
            Some(request),
        )
    }

    /// Pause an app.
    pub fn pause_app(&self, slug: &str, idempotency_key: &str) -> Result<AppSummary> {
        let path = api_path(
            format!("/api/v1/admin/apps/{}/pause", percent_encode(slug)),
            &[],
            None,
        );
        self.call_with_headers(
            Method::Post,
            &path,
            &[(IDEMPOTENCY_KEY, idempotency_key)],
            NO_BODY,
        )
    }

    /// Resume an app.
    pub fn resume_app(&self, slug: &str, idempotency_key: &str) -> Result<AppSummary> {
        let path = api_path(
            format!("/api/v1/admin/apps/{}/resume", percent_encode(slug)),
            &[],
            None,
        );
        self.call_with_headers(
            Method::Post,
            &path,
            &[(IDEMPOTENCY_KEY, idempotency_key)],
            NO_BODY,
        )
    }

    /// Remove only an app's hosting: its server apps, releases and hosted Site. The environment,
    /// its logins, files, secrets and other services stay.
    pub fn remove_hosted_app_only(&self, slug: &str) -> Result<HostedAppRemovalResult> {
        let path = format!("/api/v1/admin/apps/{}/hosting", percent_encode(slug));
        self.call(Method::Delete, &path, NO_BODY)
    }

    /// Repair an app's setup.
    pub fn repair_app(&self, slug: &str, idempotency_key: &str) -> Result<AppSummary> {
        let path = api_path(
            format!("/api/v1/admin/apps/{}/repair", percent_encode(slug)),
            &[],
            None,
        );
        self.call_with_headers(
            Method::Post,
            &path,
            &[(IDEMPOTENCY_KEY, idempotency_key)],
            NO_BODY,
        )
    }

    /// Set an app's sign-in mode.
    pub fn set_app_sign_in(
        &self,
        slug: &str,
        request: &AppSignInRequest,
        idempotency_key: &str,
    ) -> Result<AppSummary> {
        let path = api_path(
            format!("/api/v1/admin/apps/{}/sign-in", percent_encode(slug)),
            &[],
            None,
        );
        self.call_with_headers(
            Method::Post,
            &path,
            &[(IDEMPOTENCY_KEY, idempotency_key)],
            Some(request),
        )
    }

    /// Declare or remove an app's native sign-in client.
    pub fn set_app_native_sign_in(
        &self,
        slug: &str,
        request: &AppNativeSignInRequest,
        idempotency_key: &str,
    ) -> Result<AppSummary> {
        let path = api_path(
            format!("/api/v1/admin/apps/{}/native-sign-in", percent_encode(slug)),
            &[],
            None,
        );
        self.call_with_headers(
            Method::Post,
            &path,
            &[(IDEMPOTENCY_KEY, idempotency_key)],
            Some(request),
        )
    }

    /// List an app's CI deploy credentials.
    pub fn list_app_deploy_credentials(&self, slug: &str) -> Result<AppDeployCredentialList> {
        let path = api_path(
            format!(
                "/api/v1/admin/apps/{}/deploy-credentials",
                percent_encode(slug)
            ),
            &[],
            None,
        );
        self.call(Method::Get, &path, NO_BODY)
    }

    /// Create a CI deploy credential for an app.
    pub fn create_app_deploy_credential(&self, slug: &str) -> Result<AppDeployCredential> {
        let path = api_path(
            format!(
                "/api/v1/admin/apps/{}/deploy-credentials",
                percent_encode(slug)
            ),
            &[],
            None,
        );
        self.call(Method::Post, &path, NO_BODY)
    }

    /// Delete an app's CI deploy credential.
    pub fn delete_app_deploy_credential(&self, slug: &str, client_id: &str) -> Result<()> {
        let path = api_path(
            format!(
                "/api/v1/admin/apps/{}/deploy-credentials/{}",
                percent_encode(slug),
                percent_encode(client_id)
            ),
            &[],
            None,
        );
        self.call(Method::Delete, &path, NO_BODY)
    }
    /// List an app's purchase handoff credentials.
    pub fn list_purchase_handoff_credentials(
        &self,
        slug: &str,
    ) -> Result<PurchaseHandoffCredentialList> {
        let path = api_path(
            format!(
                "/api/v1/admin/apps/{}/purchase-handoff-credentials",
                percent_encode(slug)
            ),
            &[],
            None,
        );
        self.call(Method::Get, &path, NO_BODY)
    }

    /// Create a purchase handoff credential for an app.
    pub fn create_purchase_handoff_credential(
        &self,
        slug: &str,
    ) -> Result<PurchaseHandoffCredential> {
        let path = api_path(
            format!(
                "/api/v1/admin/apps/{}/purchase-handoff-credentials",
                percent_encode(slug)
            ),
            &[],
            None,
        );
        self.call(Method::Post, &path, NO_BODY)
    }

    /// Delete an app's purchase handoff credential.
    pub fn delete_purchase_handoff_credential(&self, slug: &str, client_id: &str) -> Result<()> {
        let path = api_path(
            format!(
                "/api/v1/admin/apps/{}/purchase-handoff-credentials/{}",
                percent_encode(slug),
                percent_encode(client_id)
            ),
            &[],
            None,
        );
        self.call(Method::Delete, &path, NO_BODY)
    }

    /// List an app's server credentials.
    pub fn list_app_server_credentials(&self, slug: &str) -> Result<AppServerCredentialList> {
        let path = api_path(
            format!(
                "/api/v1/admin/apps/{}/server-credentials",
                percent_encode(slug)
            ),
            &[],
            None,
        );
        self.call(Method::Get, &path, NO_BODY)
    }

    /// Create a server credential for an app that reaches the services `request` names.
    /// The secret is in this response only.
    pub fn create_app_server_credential(
        &self,
        slug: &str,
        request: &CreateEnvironmentServerCredentialRequest,
    ) -> Result<AppServerCredential> {
        let path = api_path(
            format!(
                "/api/v1/admin/apps/{}/server-credentials",
                percent_encode(slug)
            ),
            &[],
            None,
        );
        self.call(Method::Post, &path, Some(request))
    }

    /// Replace the services an app's server credential reaches.
    pub fn update_app_server_credential(
        &self,
        slug: &str,
        client_id: &str,
        request: &UpdateEnvironmentServerCredentialRequest,
    ) -> Result<EnvironmentServerCredentialSummary> {
        let path = format!(
            "/api/v1/admin/apps/{}/server-credentials/{}",
            percent_encode(slug),
            percent_encode(client_id)
        );
        self.call(Method::Patch, &path, Some(request))
    }

    /// Check every tenant's app server credentials for wrong scopes (platform operators only).
    pub fn audit_app_server_credential_scopes(&self) -> Result<AppServerCredentialScopeAudit> {
        self.call(
            Method::Get,
            "/api/v1/admin/platform/app-server-credentials/scope-audit",
            NO_BODY,
        )
    }

    /// Replace an app's server credential in place and return its one-time secret.
    pub fn replace_app_server_credential(
        &self,
        slug: &str,
        client_id: &str,
    ) -> Result<EnvironmentServerCredential> {
        let path = api_path(
            format!(
                "/api/v1/admin/apps/{}/server-credentials/{}/replace",
                percent_encode(slug),
                percent_encode(client_id)
            ),
            &[],
            None,
        );
        self.call(Method::Post, &path, NO_BODY)
    }

    /// Delete an app's server credential. Repeating a delete that failed
    /// part-way finishes it.
    pub fn delete_app_server_credential(&self, slug: &str, client_id: &str) -> Result<()> {
        let path = api_path(
            format!(
                "/api/v1/admin/apps/{}/server-credentials/{}",
                percent_encode(slug),
                percent_encode(client_id)
            ),
            &[],
            None,
        );
        self.call(Method::Delete, &path, NO_BODY)
    }

    /// Record the app's audit events. Call it with the app's server credential.
    pub fn record_app_audit_events(
        &self,
        slug: &str,
        batch: &AppAuditEventBatch,
    ) -> Result<AppWriteResult> {
        let path = api_path(
            format!("/api/v1/admin/apps/{}/audit-events", percent_encode(slug)),
            &[],
            None,
        );
        self.call(Method::Post, &path, Some(batch))
    }

    /// Record the app's usage facts. Call it with the app's server credential.
    pub fn record_app_usage(&self, slug: &str, batch: &AppUsageBatch) -> Result<AppWriteResult> {
        let path = api_path(
            format!("/api/v1/admin/apps/{}/usage", percent_encode(slug)),
            &[],
            None,
        );
        self.call(Method::Post, &path, Some(batch))
    }

    /// Ask whether a principal is still an enabled member of the organisation
    /// with access to the app. Call it with the app's server credential. An
    /// error means Custd could not answer, never a refusal.
    pub fn check_app_principal_authority(
        &self,
        slug: &str,
        request: &AppPrincipalAuthorityRequest,
    ) -> Result<AppPrincipalAuthorityDecision> {
        let path = api_path(
            format!(
                "/api/v1/admin/apps/{}/principal-authority",
                percent_encode(slug)
            ),
            &[],
            None,
        );
        self.call(Method::Post, &path, Some(request))
    }
}

pub type PurchaseHandoffCredential = AppDeployCredential;
pub type PurchaseHandoffCredentialList = AppDeployCredentialList;
/// A credential an app's own server uses to record its audit events and usage.
pub type AppServerCredential = EnvironmentServerCredential;
/// The metadata of an app's active server credentials.
pub type AppServerCredentialList = EnvironmentServerCredentialList;

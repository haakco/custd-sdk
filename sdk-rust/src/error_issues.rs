//! Error issues (Admin API `/api/v1/error-issues`).
//!
//! Request and response shapes follow the admin-api OpenAPI document.

use std::collections::BTreeMap;

use serde::{Deserialize, Serialize};
use serde_json::Value;

use crate::Result;
use crate::admin_sites::Site;
use crate::api_path::{NO_BODY, api_path};
use crate::client::CustdClient;
use crate::measurement::null_as_empty;
use crate::notifications::AlertMember;
use crate::site_monitors::SiteAlertDestinationRequest;
use crate::transport::{Method, percent_encode};

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ErrorIssueListResponse {
    #[serde(default, deserialize_with = "null_as_empty")]
    pub issues: Vec<ErrorIssue>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub next_cursor: Option<String>,
    pub open_count: i64,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ErrorIssue {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub affected_users: Option<i64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub app_environment_id: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub app_name: Option<String>,
    pub culprit: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub environment_name: Option<String>,
    #[serde(default, deserialize_with = "null_as_empty")]
    pub environments: Vec<String>,
    pub event_count: i64,
    pub exception_type: String,
    pub fingerprint: String,
    pub first_release: String,
    pub first_seen_at: String,
    pub last_release: String,
    pub last_seen_at: String,
    pub platform: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub regressed_at: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub resolved_at: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub resolved_release: Option<String>,
    pub site_name: String,
    pub site_uuid: String,
    pub state: ErrorIssueState,
    pub title: String,
    pub uuid: String,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ErrorIssueDetail {
    pub issue: ErrorIssue,
    pub latest_event: ErrorIssueEvent,
    pub latest_event_uuid: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub symbolication_status: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ErrorIssueDetailWithCompanyName {
    #[serde(flatten)]
    pub detail: ErrorIssueDetail,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub company_name: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ErrorIssueEvent {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub correlation_id: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub environment: Option<String>,
    #[serde(default, deserialize_with = "null_as_empty")]
    pub exceptions: Vec<ErrorIssueException>,
    pub fingerprint: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub level: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub platform: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub release: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub runtime_name: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub runtime_version: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub sdk_name: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub sdk_version: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub site_uuid: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub truncated: Option<bool>,
    #[serde(
        default,
        deserialize_with = "null_as_empty",
        skip_serializing_if = "Vec::is_empty"
    )]
    pub breadcrumbs: Vec<ErrorIssueBreadcrumb>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub commit: Option<String>,
    #[serde(
        default,
        deserialize_with = "null_as_empty",
        skip_serializing_if = "BTreeMap::is_empty"
    )]
    pub contexts: BTreeMap<String, BTreeMap<String, Value>>,
    #[serde(
        default,
        deserialize_with = "null_as_empty",
        skip_serializing_if = "BTreeMap::is_empty"
    )]
    pub extra: BTreeMap<String, Value>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub logger: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub message: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub request: Option<ErrorIssueRequestContext>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub server_name: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub span_id: Option<String>,
    #[serde(
        default,
        deserialize_with = "null_as_empty",
        skip_serializing_if = "BTreeMap::is_empty"
    )]
    pub tags: BTreeMap<String, String>,
    #[serde(
        default,
        deserialize_with = "null_as_empty",
        skip_serializing_if = "Vec::is_empty"
    )]
    pub threads: Vec<ErrorIssueThread>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub trace_id: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub transaction: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub user: Option<ErrorIssueUserContext>,
}

/// One thing that happened before an error.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ErrorIssueBreadcrumb {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub category: Option<String>,
    #[serde(
        default,
        deserialize_with = "null_as_empty",
        skip_serializing_if = "BTreeMap::is_empty"
    )]
    pub data: BTreeMap<String, Value>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub level: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub message: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub timestamp: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub r#type: Option<String>,
}

/// The HTTP request an error happened in.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ErrorIssueRequestContext {
    #[serde(
        default,
        deserialize_with = "null_as_empty",
        skip_serializing_if = "BTreeMap::is_empty"
    )]
    pub headers: BTreeMap<String, String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub method: Option<String>,
    #[serde(
        default,
        deserialize_with = "null_as_empty",
        skip_serializing_if = "BTreeMap::is_empty"
    )]
    pub query: BTreeMap<String, String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub route: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub status_code: Option<i64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub url: Option<String>,
}

/// One thread at the time of an error.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ErrorIssueThread {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub crashed: Option<bool>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub current: Option<bool>,
    #[serde(
        default,
        deserialize_with = "null_as_empty",
        skip_serializing_if = "Vec::is_empty"
    )]
    pub frames: Vec<ErrorIssueFrame>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub id: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub name: Option<String>,
}

/// The user an error happened to.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ErrorIssueUserContext {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub email: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub id: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub ip_address: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub username: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ErrorIssueException {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub capture_mechanism: Option<String>,
    #[serde(
        default,
        deserialize_with = "null_as_empty",
        skip_serializing_if = "Vec::is_empty"
    )]
    pub frames: Vec<ErrorIssueFrame>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub frames_omitted: Option<i64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub handled: Option<bool>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub module: Option<String>,
    pub r#type: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub value: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ErrorIssueFrame {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub column: Option<i64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub context_line: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub filename: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub function: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub in_app: Option<bool>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub line: Option<i64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub module: Option<String>,
    #[serde(
        default,
        deserialize_with = "null_as_empty",
        skip_serializing_if = "Vec::is_empty"
    )]
    pub post_context: Vec<String>,
    #[serde(
        default,
        deserialize_with = "null_as_empty",
        skip_serializing_if = "Vec::is_empty"
    )]
    pub pre_context: Vec<String>,
    #[serde(
        default,
        deserialize_with = "null_as_empty",
        skip_serializing_if = "BTreeMap::is_empty"
    )]
    pub vars: BTreeMap<String, String>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ErrorIssueStateRequest {
    pub state: ErrorIssueState,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum ErrorIssueState {
    #[serde(rename = "open")]
    Open,
    #[serde(rename = "resolved")]
    Resolved,
    #[serde(rename = "ignored")]
    Ignored,
}

impl ErrorIssueState {
    /// The wire value.
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Open => "open",
            Self::Resolved => "resolved",
            Self::Ignored => "ignored",
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum ErrorIssuesState {
    #[serde(rename = "open")]
    Open,
    #[serde(rename = "resolved")]
    Resolved,
    #[serde(rename = "ignored")]
    Ignored,
    #[serde(rename = "all")]
    All,
}

impl ErrorIssuesState {
    /// The wire value.
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Open => "open",
            Self::Resolved => "resolved",
            Self::Ignored => "ignored",
            Self::All => "all",
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum ErrorIssuesSort {
    #[serde(rename = "recent")]
    Recent,
    #[serde(rename = "frequent")]
    Frequent,
}

impl ErrorIssuesSort {
    /// The wire value.
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Recent => "recent",
            Self::Frequent => "frequent",
        }
    }
}

/// Filter parameters for listing error issues.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct ErrorIssueListQuery {
    pub site_uuid: Option<String>,
    pub app_environment_id: Option<String>,
    pub state: Option<ErrorIssuesState>,
    pub sort: Option<ErrorIssuesSort>,
    pub limit: Option<i64>,
    pub cursor: Option<String>,
}

/// Request to link or unlink a Site with an auth environment.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SiteAppEnvironmentLinkRequest {
    /// Auth environment UUID to link, or `None` (`null`) to unlink.
    pub environment_id: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppLinkCandidate {
    pub app_name: String,
    pub app_slug: String,
    pub environment_id: String,
    pub environment_name: String,
    pub environment_slug: String,
    pub reason: String,
    pub score: i64,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppLinkSuggestion {
    #[serde(default, deserialize_with = "null_as_empty")]
    pub candidates: Vec<AppLinkCandidate>,
    pub environment: String,
    pub site_name: String,
    pub site_uuid: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppLinkSuggestionsResponse {
    #[serde(default, deserialize_with = "null_as_empty")]
    pub suggestions: Vec<AppLinkSuggestion>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ErrorMessageCaptureRequest {
    pub enabled: bool,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ServerErrorSite {
    pub created: bool,
    pub site: Site,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub write_key: Option<String>,
    /// Whether the app received the write key. If not, set it there yourself.
    pub synced: bool,
}

/// A server error Site's new write key.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ServerErrorSiteKeyResponse {
    pub write_key: String,
    /// Whether the app received the new write key. If not, set it there yourself.
    pub synced: bool,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ServerErrorSiteEnabledRequest {
    pub enabled: bool,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppEnvironmentAlertDestination {
    pub environment_id: String,
    #[serde(default, deserialize_with = "null_as_empty")]
    pub recipients: Vec<AlertMember>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppErrorMessageCaptureResponse {
    pub updated_count: i64,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ErrorSourceMapSummary {
    pub artifact_path: String,
    pub byte_size: i64,
    pub content_sha256: String,
    pub created_at: String,
    pub release_name: String,
    pub site_uuid: String,
    pub uuid: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ErrorSourceMapListResponse {
    #[serde(default, deserialize_with = "null_as_empty")]
    pub source_maps: Vec<ErrorSourceMapSummary>,
    /// True when more maps match than the newest 200 listed. Narrow by Site or release.
    pub truncated: bool,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ErrorSourceMapUploadRequest {
    pub artifact_path: String,
    pub content: String,
    pub release_name: String,
    pub site_uuid: String,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ErrorSourceMapReleaseDeleteResponse {
    pub deleted_count: i64,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ReleaseCommitRequest {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub active_until: Option<String>,
    pub commit_sha: String,
    pub release_name: String,
    pub repository: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ReleaseCommitSummary {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub active_until: Option<String>,
    pub commit_sha: String,
    pub release_name: String,
    pub repository: String,
    pub updated_at: String,
}

/// The active releases whose commit indexes must be kept.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct ReleaseRetentionHorizon {
    #[serde(default, deserialize_with = "null_as_empty")]
    pub releases: Vec<ReleaseCommitSummary>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum ErrorIssueExportFormat {
    #[serde(rename = "json")]
    Json,
    #[serde(rename = "csv")]
    Csv,
}

impl ErrorIssueExportFormat {
    /// The wire value.
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Json => "json",
            Self::Csv => "csv",
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum ErrorIssueExportStatus {
    #[serde(rename = "pending")]
    Pending,
    #[serde(rename = "completed")]
    Completed,
    #[serde(rename = "failed")]
    Failed,
}

impl ErrorIssueExportStatus {
    /// The wire value.
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Pending => "pending",
            Self::Completed => "completed",
            Self::Failed => "failed",
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ErrorIssueExportRequest {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub app_environment_id: Option<String>,
    pub format: ErrorIssueExportFormat,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ErrorIssueExport {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub app_environment_id: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub completed_at: Option<String>,
    pub created_at: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub error_message: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub expires_at: Option<String>,
    pub format: ErrorIssueExportFormat,
    pub issue_count: i64,
    pub status: ErrorIssueExportStatus,
    pub uuid: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ErrorIssueExportListResponse {
    #[serde(default, deserialize_with = "null_as_empty")]
    pub exports: Vec<ErrorIssueExport>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MobileErrorKey {
    pub created_at: String,
    pub enabled: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub expires_at: Option<String>,
    pub key_prefix: String,
    pub key_uuid: String,
    pub name: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub revoked_at: Option<String>,
    pub site_uuid: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MobileErrorKeyListResponse {
    #[serde(default, deserialize_with = "null_as_empty")]
    pub keys: Vec<MobileErrorKey>,
    pub mobile_error_intake_enabled: bool,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MobileErrorKeyCreateRequest {
    /// A label such as `iOS Prod`.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub name: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MobileErrorKeyCreateResponse {
    pub key: MobileErrorKey,
    pub mobile_key: String,
}

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MobileErrorKeyRotateRequest {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub overlap_hours: Option<i64>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MobileErrorKeyRotateResponse {
    pub key: MobileErrorKey,
    pub mobile_key: String,
    pub previous_key: MobileErrorKey,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MobileErrorKeyEnabledRequest {
    pub enabled: bool,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MobileErrorIntakeRequest {
    pub enabled: bool,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MobileErrorIntakeResponse {
    pub mobile_error_intake_enabled: bool,
}

/// A downloaded error issue export and its media type.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ErrorIssueExportDownload {
    pub content_type: String,
    pub bytes: Vec<u8>,
}

impl CustdClient {
    /// List a tenant's error issues using a typed filter query.
    pub fn list_error_issues_query(
        &self,
        query: &ErrorIssueListQuery,
        company_slug: Option<&str>,
    ) -> Result<ErrorIssueListResponse> {
        let path = api_path(
            "/api/v1/error-issues".to_owned(),
            &[
                ("siteUuid", query.site_uuid.clone()),
                ("appEnvironmentId", query.app_environment_id.clone()),
                ("state", query.state.map(|v| v.as_str().to_owned())),
                ("sort", query.sort.map(|v| v.as_str().to_owned())),
                ("limit", query.limit.map(|v| v.to_string())),
                ("cursor", query.cursor.clone()),
            ],
            company_slug,
        );
        self.call(Method::Get, &path, NO_BODY)
    }

    /// List a tenant's error issues.
    pub fn list_error_issues(
        &self,
        site_uuid: Option<&str>,
        state: Option<ErrorIssuesState>,
        sort: Option<ErrorIssuesSort>,
        limit: Option<i64>,
        cursor: Option<&str>,
        company_slug: Option<&str>,
    ) -> Result<ErrorIssueListResponse> {
        let query = ErrorIssueListQuery {
            site_uuid: site_uuid.map(str::to_owned),
            app_environment_id: None,
            state,
            sort,
            limit,
            cursor: cursor.map(str::to_owned),
        };
        self.list_error_issues_query(&query, company_slug)
    }

    /// Get one error issue with its latest error.
    pub fn get_error_issue(
        &self,
        issue_uuid: &str,
        company_slug: Option<&str>,
    ) -> Result<ErrorIssueDetail> {
        self.get_error_issue_record(issue_uuid, company_slug)
    }

    /// Get one error issue with its latest error and company name.
    pub fn get_error_issue_with_company_name(
        &self,
        issue_uuid: &str,
        company_slug: Option<&str>,
    ) -> Result<ErrorIssueDetailWithCompanyName> {
        self.get_error_issue_record(issue_uuid, company_slug)
    }

    fn get_error_issue_record<T: serde::de::DeserializeOwned>(
        &self,
        issue_uuid: &str,
        company_slug: Option<&str>,
    ) -> Result<T> {
        let path = api_path(
            format!("/api/v1/error-issues/{}", percent_encode(issue_uuid)),
            &[],
            company_slug,
        );
        self.call(Method::Get, &path, NO_BODY)
    }

    /// Resolve, ignore or reopen an error issue.
    pub fn update_error_issue_state(
        &self,
        issue_uuid: &str,
        request: &ErrorIssueStateRequest,
        company_slug: Option<&str>,
    ) -> Result<ErrorIssue> {
        let path = api_path(
            format!("/api/v1/error-issues/{}/state", percent_encode(issue_uuid)),
            &[],
            company_slug,
        );
        self.call(Method::Post, &path, Some(request))
    }

    /// Link or unlink a Site with an auth environment.
    pub fn set_site_app_environment(
        &self,
        site_uuid: &str,
        request: &SiteAppEnvironmentLinkRequest,
        company_slug: Option<&str>,
    ) -> Result<Site> {
        let path = api_path(
            format!(
                "/api/v1/sites/{}/app-environment",
                percent_encode(site_uuid)
            ),
            &[],
            company_slug,
        );
        self.call(Method::Put, &path, Some(request))
    }

    /// Suggest auth environments to link with unlinked Sites.
    pub fn list_site_app_link_suggestions(
        &self,
        company_slug: Option<&str>,
    ) -> Result<AppLinkSuggestionsResponse> {
        let path = api_path(
            "/api/v1/sites/app-link-suggestions".to_owned(),
            &[],
            company_slug,
        );
        self.call(Method::Get, &path, NO_BODY)
    }

    /// Enable or disable scrubbed error message capture for one Site.
    pub fn set_site_error_message_capture(
        &self,
        site_uuid: &str,
        request: &ErrorMessageCaptureRequest,
        company_slug: Option<&str>,
    ) -> Result<Site> {
        let path = api_path(
            format!(
                "/api/v1/sites/{}/error-message-capture",
                percent_encode(site_uuid)
            ),
            &[],
            company_slug,
        );
        self.call(Method::Put, &path, Some(request))
    }

    /// Ensure a Custd-managed server error Site exists for an auth environment.
    pub fn ensure_environment_server_error_site(
        &self,
        environment_id: &str,
        company_slug: Option<&str>,
    ) -> Result<ServerErrorSite> {
        let path = api_path(
            format!(
                "/api/v1/admin/environments/{}/server-error-site",
                percent_encode(environment_id)
            ),
            &[],
            company_slug,
        );
        self.call(Method::Post, &path, NO_BODY)
    }

    /// Rotate the write key of an auth environment's server error Site.
    pub fn rotate_environment_server_error_site_key(
        &self,
        environment_id: &str,
        company_slug: Option<&str>,
    ) -> Result<ServerErrorSiteKeyResponse> {
        let path = api_path(
            format!(
                "/api/v1/admin/environments/{}/server-error-site/rotate-key",
                percent_encode(environment_id)
            ),
            &[],
            company_slug,
        );
        self.call(Method::Post, &path, NO_BODY)
    }

    /// Enable or disable an auth environment's server error Site.
    pub fn set_environment_server_error_site_enabled(
        &self,
        environment_id: &str,
        request: &ServerErrorSiteEnabledRequest,
        company_slug: Option<&str>,
    ) -> Result<Site> {
        let path = api_path(
            format!(
                "/api/v1/admin/environments/{}/server-error-site/enabled",
                percent_encode(environment_id)
            ),
            &[],
            company_slug,
        );
        self.call(Method::Put, &path, Some(request))
    }

    /// Read error alert recipients configured for an auth environment.
    pub fn get_environment_alert_recipients(
        &self,
        environment_id: &str,
        company_slug: Option<&str>,
    ) -> Result<AppEnvironmentAlertDestination> {
        let path = api_path(
            format!(
                "/api/v1/admin/environments/{}/alert-recipients",
                percent_encode(environment_id)
            ),
            &[],
            company_slug,
        );
        self.call(Method::Get, &path, NO_BODY)
    }

    /// Replace error alert recipients configured for an auth environment.
    pub fn set_environment_alert_recipients(
        &self,
        environment_id: &str,
        request: &SiteAlertDestinationRequest,
        company_slug: Option<&str>,
    ) -> Result<AppEnvironmentAlertDestination> {
        let path = api_path(
            format!(
                "/api/v1/admin/environments/{}/alert-recipients",
                percent_encode(environment_id)
            ),
            &[],
            company_slug,
        );
        self.call(Method::Put, &path, Some(request))
    }

    /// Enable or disable scrubbed error message capture for every Site linked to an environment.
    pub fn set_environment_error_message_capture(
        &self,
        environment_id: &str,
        request: &ErrorMessageCaptureRequest,
        company_slug: Option<&str>,
    ) -> Result<AppErrorMessageCaptureResponse> {
        let path = api_path(
            format!(
                "/api/v1/admin/environments/{}/error-message-capture",
                percent_encode(environment_id)
            ),
            &[],
            company_slug,
        );
        self.call(Method::Put, &path, Some(request))
    }

    /// List uploaded error source maps.
    pub fn list_error_source_maps(
        &self,
        site_uuid: Option<&str>,
        release_name: Option<&str>,
        company_slug: Option<&str>,
    ) -> Result<ErrorSourceMapListResponse> {
        let path = api_path(
            "/api/v1/error-sourcemaps".to_owned(),
            &[
                ("siteUuid", site_uuid.map(str::to_owned)),
                ("releaseName", release_name.map(str::to_owned)),
            ],
            company_slug,
        );
        self.call(Method::Get, &path, NO_BODY)
    }

    /// Upload an error source map for a Site release artifact.
    pub fn upload_error_source_map(
        &self,
        request: &ErrorSourceMapUploadRequest,
        company_slug: Option<&str>,
    ) -> Result<ErrorSourceMapSummary> {
        let path = api_path("/api/v1/error-sourcemaps".to_owned(), &[], company_slug);
        self.call(Method::Post, &path, Some(request))
    }

    /// Delete one uploaded error source map.
    pub fn delete_error_source_map(
        &self,
        source_map_uuid: &str,
        company_slug: Option<&str>,
    ) -> Result<()> {
        let path = api_path(
            format!(
                "/api/v1/error-sourcemaps/{}",
                percent_encode(source_map_uuid)
            ),
            &[],
            company_slug,
        );
        self.call(Method::Delete, &path, NO_BODY)
    }

    /// Delete every uploaded error source map for a Site release.
    pub fn delete_error_source_maps_by_release(
        &self,
        site_uuid: &str,
        release_name: &str,
        company_slug: Option<&str>,
    ) -> Result<ErrorSourceMapReleaseDeleteResponse> {
        let path = api_path(
            "/api/v1/error-sourcemaps/releases".to_owned(),
            &[
                ("siteUuid", Some(site_uuid.to_owned())),
                ("releaseName", Some(release_name.to_owned())),
            ],
            company_slug,
        );
        self.call(Method::Delete, &path, NO_BODY)
    }

    /// Record or update the commit metadata for a release.
    pub fn upsert_release_commit(
        &self,
        request: &ReleaseCommitRequest,
        company_slug: Option<&str>,
    ) -> Result<ReleaseCommitSummary> {
        let path = api_path("/api/v1/releases/commits".to_owned(), &[], company_slug);
        self.call(Method::Post, &path, Some(request))
    }

    /// List the active releases whose commit indexes must be kept.
    pub fn get_release_retention_horizon(
        &self,
        company_slug: Option<&str>,
    ) -> Result<ReleaseRetentionHorizon> {
        let path = api_path(
            "/api/v1/releases/retention-horizon".to_owned(),
            &[],
            company_slug,
        );
        self.call(Method::Get, &path, NO_BODY)
    }

    /// List error issue exports for a tenant.
    pub fn list_error_issue_exports(
        &self,
        company_slug: Option<&str>,
    ) -> Result<ErrorIssueExportListResponse> {
        let path = api_path("/api/v1/error-issues/exports".to_owned(), &[], company_slug);
        self.call(Method::Get, &path, NO_BODY)
    }

    /// Start an error issue export in JSON or CSV format.
    pub fn create_error_issue_export(
        &self,
        request: &ErrorIssueExportRequest,
        company_slug: Option<&str>,
    ) -> Result<ErrorIssueExport> {
        let path = api_path("/api/v1/error-issues/exports".to_owned(), &[], company_slug);
        self.call(Method::Post, &path, Some(request))
    }

    /// Get the status and metadata of one error issue export.
    pub fn get_error_issue_export(
        &self,
        export_uuid: &str,
        company_slug: Option<&str>,
    ) -> Result<ErrorIssueExport> {
        let path = api_path(
            format!(
                "/api/v1/error-issues/exports/{}",
                percent_encode(export_uuid)
            ),
            &[],
            company_slug,
        );
        self.call(Method::Get, &path, NO_BODY)
    }

    /// Download a completed error issue export as raw JSON or CSV bytes.
    pub fn download_error_issue_export(
        &self,
        export_uuid: &str,
        company_slug: Option<&str>,
    ) -> Result<ErrorIssueExportDownload> {
        let path = api_path(
            format!(
                "/api/v1/error-issues/exports/{}/download",
                percent_encode(export_uuid)
            ),
            &[],
            company_slug,
        );
        let response = self.send_bytes(Method::Get, &path, None)?;
        let content_type = response
            .header("content-type")
            .unwrap_or("application/octet-stream")
            .to_owned();
        Ok(ErrorIssueExportDownload {
            content_type,
            bytes: response.body,
        })
    }

    /// List mobile error-intake keys and intake kill-switch state for a Site.
    pub fn list_site_mobile_error_keys(
        &self,
        site_uuid: &str,
        company_slug: Option<&str>,
    ) -> Result<MobileErrorKeyListResponse> {
        let path = api_path(
            format!(
                "/api/v1/sites/{}/mobile-error-keys",
                percent_encode(site_uuid)
            ),
            &[],
            company_slug,
        );
        self.call(Method::Get, &path, NO_BODY)
    }

    /// Create a mobile error-intake key for a Site; the plaintext key is returned once.
    pub fn create_site_mobile_error_key(
        &self,
        site_uuid: &str,
        request: &MobileErrorKeyCreateRequest,
        company_slug: Option<&str>,
    ) -> Result<MobileErrorKeyCreateResponse> {
        let path = api_path(
            format!(
                "/api/v1/sites/{}/mobile-error-keys",
                percent_encode(site_uuid)
            ),
            &[],
            company_slug,
        );
        self.call(Method::Post, &path, Some(request))
    }

    /// Rotate a Site mobile error-intake key with an optional overlap window (0..168 hours, default 24).
    pub fn rotate_site_mobile_error_key(
        &self,
        site_uuid: &str,
        key_uuid: &str,
        request: Option<&MobileErrorKeyRotateRequest>,
        company_slug: Option<&str>,
    ) -> Result<MobileErrorKeyRotateResponse> {
        let path = api_path(
            format!(
                "/api/v1/sites/{}/mobile-error-keys/{}/rotate",
                percent_encode(site_uuid),
                percent_encode(key_uuid)
            ),
            &[],
            company_slug,
        );
        self.call(Method::Post, &path, request)
    }

    /// Enable or disable a Site mobile error-intake key.
    pub fn set_site_mobile_error_key_enabled(
        &self,
        site_uuid: &str,
        key_uuid: &str,
        request: &MobileErrorKeyEnabledRequest,
        company_slug: Option<&str>,
    ) -> Result<MobileErrorKey> {
        let path = api_path(
            format!(
                "/api/v1/sites/{}/mobile-error-keys/{}/enabled",
                percent_encode(site_uuid),
                percent_encode(key_uuid)
            ),
            &[],
            company_slug,
        );
        self.call(Method::Put, &path, Some(request))
    }

    /// Permanently revoke a Site mobile error-intake key.
    pub fn revoke_site_mobile_error_key(
        &self,
        site_uuid: &str,
        key_uuid: &str,
        company_slug: Option<&str>,
    ) -> Result<()> {
        let path = api_path(
            format!(
                "/api/v1/sites/{}/mobile-error-keys/{}",
                percent_encode(site_uuid),
                percent_encode(key_uuid)
            ),
            &[],
            company_slug,
        );
        self.call(Method::Delete, &path, NO_BODY)
    }

    /// Enable or disable mobile error intake for a Site.
    pub fn set_site_mobile_error_intake_enabled(
        &self,
        site_uuid: &str,
        request: &MobileErrorIntakeRequest,
        company_slug: Option<&str>,
    ) -> Result<MobileErrorIntakeResponse> {
        let path = api_path(
            format!(
                "/api/v1/sites/{}/mobile-error-intake",
                percent_encode(site_uuid)
            ),
            &[],
            company_slug,
        );
        self.call(Method::Put, &path, Some(request))
    }
}

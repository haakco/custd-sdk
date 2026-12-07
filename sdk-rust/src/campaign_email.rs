//! Campaign email (Admin API): permissions, revisions, runs and the welcome campaign.
//!
//! Request and response shapes follow the admin-api OpenAPI document.

use std::{collections::BTreeMap, fmt};

use serde::{Deserialize, Serialize};

use crate::api_path::{NO_BODY, api_path};
use crate::client::{CustdClient, checked, decode};
use crate::measurement::null_as_empty;
use crate::transport::{Method, percent_encode};
use crate::{Error, Result};

#[derive(Debug, Clone, PartialEq, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CampaignRecipient {
    pub email: String,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CampaignPermission {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub confirmed_at: Option<String>,
    pub eligible: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub withdrawn_at: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CampaignConfirmation {
    pub confirmed_at: String,
    pub email: String,
    pub evidence_ref: String,
    pub source: String,
}

#[derive(Debug, Clone, PartialEq, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CampaignEmailRevisionPublishRequest {
    pub artifact_json: String,
    pub revision: String,
}

#[derive(Debug, Clone, PartialEq, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PublishOwnedCampaignEmailRevisionRequest {
    pub artifact_json: String,
    pub owner_subject: String,
    pub revision: String,
}

#[derive(Debug, Clone, PartialEq, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PreviewOwnedCampaignEmailRevisionRequest {
    pub owner_subject: String,
    #[serde(default)]
    pub slots: BTreeMap<String, String>,
}

#[derive(Debug, Clone, PartialEq, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CampaignDraftSource {
    pub source_format: String,
    pub markup: String,
    pub subject: String,
    pub preview_text: String,
    pub text: String,
    #[serde(default)]
    pub variables: BTreeMap<String, String>,
}

/// The mail one sending connection carries.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum SendingStream {
    /// Newsletters; needs a bulk sending key.
    Campaign,
    /// Receipts.
    Transactional,
}

impl SendingStream {
    const fn as_str(self) -> &'static str {
        match self {
            Self::Campaign => "campaign",
            Self::Transactional => "transactional",
        }
    }
}

/// The sender and send-only key for one stream. Custd stores the token encrypted and never returns it.
#[derive(Clone, PartialEq, Eq, Serialize)]
pub struct SendingConnectionRequest {
    pub from: String,
    pub token: String,
}

impl fmt::Debug for SendingConnectionRequest {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.debug_struct("SendingConnectionRequest")
            .field("from", &self.from)
            .field("token", &"<redacted>")
            .finish()
    }
}

#[derive(Debug, Clone, PartialEq, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PreviewOwnedCampaignEmailDraftRequest {
    pub owner_subject: String,
    pub source: CampaignDraftSource,
    #[serde(default)]
    pub values: BTreeMap<String, String>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CampaignDraftPreviewContent {
    pub subject: String,
    pub html: String,
    pub text: String,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CampaignDraftPublication {
    pub revision: String,
    pub artifact_json: String,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CampaignDraftPreviewResult {
    pub preview: CampaignDraftPreviewContent,
    pub publication: CampaignDraftPublication,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CampaignEmailRevision {
    pub artifact_json: String,
    pub published_at: String,
    pub revision: String,
}

/// A tenant's campaign signup form and its public URL when enabled.
#[derive(Debug, Clone, PartialEq, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CampaignSignupForm {
    pub enabled: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub url: Option<String>,
}

/// Enables or disables a tenant's campaign signup form.
#[derive(Debug, Clone, PartialEq, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CampaignSignupFormRequest {
    pub enabled: bool,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CampaignAudienceList {
    pub created_at: String,
    pub name: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub signup_url: Option<String>,
    pub uuid: String,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CampaignAudienceListResponse {
    #[serde(default, deserialize_with = "null_as_empty")]
    pub lists: Vec<CampaignAudienceList>,
}

#[derive(Debug, Clone, PartialEq, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CampaignAudienceListCreateRequest {
    pub name: String,
}

#[derive(Debug, Clone, PartialEq, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CampaignRenderRequest {
    #[serde(default)]
    pub slots: BTreeMap<String, String>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CampaignRenderResult {
    pub company_uuid: String,
    pub company_slug: String,
    pub html: String,
    pub subject: String,
    pub text: String,
}

#[derive(Debug, Clone, PartialEq, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CampaignRunScheduleRequest {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub audience_digest: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub audience_list_id: Option<String>,
    pub campaign: CampaignTestSelection,
    pub id: String,
    #[serde(default, deserialize_with = "null_as_empty")]
    pub recipients: Vec<String>,
    pub scheduled_at: String,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CampaignRunStatus {
    pub cancelled: i64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub cancelled_at: Option<String>,
    #[serde(default, deserialize_with = "null_as_empty")]
    pub deliveries: Vec<CampaignRunRecipientStatus>,
    pub excluded: i64,
    pub failed: i64,
    pub id: String,
    pub pending: i64,
    pub processing: i64,
    pub recipients: i64,
    pub revision: String,
    pub scheduled_at: String,
    pub sent: i64,
}

#[derive(Debug, Clone, PartialEq, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CampaignTestSelection {
    pub revision: String,
    #[serde(default)]
    pub values: BTreeMap<String, String>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CampaignRunRecipientStatus {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub delivery_uuid: Option<String>,
    pub position: i64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub reason: Option<String>,
    pub state: String,
}

#[derive(Debug, Clone, PartialEq, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CampaignWelcomeDefinition {
    pub reminder: CampaignTestSelection,
    pub version: String,
    pub welcome: CampaignTestSelection,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CampaignWelcomeState {
    pub paused: bool,
    pub version: String,
}

#[derive(Debug, Clone, PartialEq, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CampaignWelcomePause {
    #[serde(default)]
    pub paused: Option<bool>,
}

#[derive(Debug, Clone, PartialEq, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CampaignWelcomeSignup {
    pub confirmed_at: String,
    pub contact_id: String,
    pub email: String,
    pub evidence_ref: String,
    pub evidence_source: String,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CampaignWelcomeEnrollment {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub activated_at: Option<String>,
    pub contact_id: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub earliest_reminder_at: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub reminder_run_id: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub version: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub welcome_run_id: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CampaignWelcomeActivation {
    pub activated_at: String,
    pub contact_id: String,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum CampaignContactFieldType {
    Text,
    Integer,
    Boolean,
    Date,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct CampaignContactField {
    pub key: String,
    pub label: String,
    #[serde(rename = "type")]
    pub field_type: CampaignContactFieldType,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct CampaignContactFieldList {
    #[serde(default, deserialize_with = "null_as_empty")]
    pub fields: Vec<CampaignContactField>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct CampaignContactValue {
    pub key: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub text: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub integer: Option<i64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub boolean: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub date: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct CampaignContactProfileUpdate {
    pub email: String,
    pub values: Vec<CampaignContactValue>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct CampaignContactProfile {
    pub uuid: String,
    pub email: String,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct CampaignContactProfileDetail {
    pub uuid: String,
    pub email: String,
    #[serde(default, deserialize_with = "null_as_empty")]
    pub values: Vec<CampaignContactValue>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CampaignAudienceSegmentDraft {
    pub name: String,
    pub audience_list_id: String,
    pub predicates: Vec<CampaignContactValue>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CampaignAudienceSegment {
    pub uuid: String,
    pub name: String,
    pub audience_list_id: String,
    #[serde(default, deserialize_with = "null_as_empty")]
    pub predicates: Vec<CampaignContactValue>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct CampaignAudienceSegmentList {
    #[serde(default, deserialize_with = "null_as_empty")]
    pub segments: Vec<CampaignAudienceSegment>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct CampaignContactCsvRefusal {
    pub row: u32,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub field: Option<String>,
    pub reason: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct CampaignContactCsvImport {
    pub imported: u32,
    #[serde(deserialize_with = "null_as_empty")]
    pub refusals: Vec<CampaignContactCsvRefusal>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct CampaignContactCsvExport {
    pub content: Vec<u8>,
    pub next_after: Option<String>,
}

/// A refused CSV batch retains row details and the server's support identifier.
#[derive(Debug)]
pub enum CampaignContactCsvImportError {
    Refused {
        result: CampaignContactCsvImport,
        request_id: Option<String>,
    },
    Request(Error),
}

impl From<Error> for CampaignContactCsvImportError {
    fn from(error: Error) -> Self {
        Self::Request(error)
    }
}

impl fmt::Display for CampaignContactCsvImportError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::Refused { .. } => {
                write!(f, "custd: campaign contact CSV import refused (HTTP 422)")
            }
            Self::Request(error) => write!(f, "{error}"),
        }
    }
}

impl std::error::Error for CampaignContactCsvImportError {
    fn source(&self) -> Option<&(dyn std::error::Error + 'static)> {
        match self {
            Self::Refused { .. } => None,
            Self::Request(error) => Some(error),
        }
    }
}

fn contacts_path(company_slug: &str) -> String {
    format!(
        "/api/v1/campaign-email/contacts/{}",
        percent_encode(company_slug)
    )
}

fn sending_connection_path(slug: &str, stream: SendingStream) -> String {
    format!(
        "/api/v1/campaign-email/sending-connections/{}/{}",
        percent_encode(slug),
        stream.as_str()
    )
}

impl CustdClient {
    /// Read a tenant's campaign signup form using its administrator credential.
    pub fn get_campaign_signup_form(&self, company_slug: &str) -> Result<CampaignSignupForm> {
        let path = format!(
            "/api/v1/campaign-email/signup-forms/{}",
            percent_encode(company_slug)
        );
        self.call(Method::Get, &path, NO_BODY)
    }

    /// Enable or disable a tenant's campaign signup form.
    pub fn set_campaign_signup_form(
        &self,
        company_slug: &str,
        request: &CampaignSignupFormRequest,
    ) -> Result<CampaignSignupForm> {
        let path = format!(
            "/api/v1/campaign-email/signup-forms/{}",
            percent_encode(company_slug)
        );
        self.call(Method::Put, &path, Some(request))
    }

    /// List the tenant's named campaign audience lists.
    pub fn list_campaign_audience_lists(
        &self,
        company_slug: &str,
    ) -> Result<CampaignAudienceListResponse> {
        let path = format!(
            "/api/v1/campaign-email/audience-lists/{}",
            percent_encode(company_slug)
        );
        self.call(Method::Get, &path, NO_BODY)
    }

    /// Create a named campaign audience list for a tenant.
    pub fn create_campaign_audience_list(
        &self,
        company_slug: &str,
        request: &CampaignAudienceListCreateRequest,
    ) -> Result<CampaignAudienceList> {
        let path = format!(
            "/api/v1/campaign-email/audience-lists/{}",
            percent_encode(company_slug)
        );
        self.call(Method::Post, &path, Some(request))
    }

    /// Atomically import contact fields without changing campaign consent.
    pub fn import_campaign_contacts_csv(
        &self,
        company_slug: &str,
        content: Vec<u8>,
    ) -> std::result::Result<CampaignContactCsvImport, CampaignContactCsvImportError> {
        let path = format!("{}/import", contacts_path(company_slug));
        let response =
            self.exchange_bytes(Method::Post, &path, &[], Some(("text/csv", content)))?;
        if response.status == 422
            && let Ok(result) = decode::<CampaignContactCsvImport>(&response.body)
        {
            let request_id = match checked(response) {
                Err(Error::Api(error)) => error.request_id,
                _ => None,
            };
            return Err(CampaignContactCsvImportError::Refused { result, request_id });
        }
        Ok(decode(&checked(response)?.body)?)
    }

    /// Export a CSV page as raw bytes. Pass its next cursor to read the following page.
    pub fn export_campaign_contacts_csv(
        &self,
        company_slug: &str,
        after: Option<&str>,
    ) -> Result<CampaignContactCsvExport> {
        let mut path = format!("{}/export", contacts_path(company_slug));
        if let Some(cursor) = after.filter(|cursor| !cursor.is_empty()) {
            path.push_str(&format!("?after={}", percent_encode(cursor)));
        }
        let response =
            self.send_bytes_with_headers(Method::Get, &path, &[("Accept", "text/csv")], None)?;
        Ok(CampaignContactCsvExport {
            next_after: response.header("x-custd-next-cursor").map(str::to_owned),
            content: response.body,
        })
    }

    /// List saved audience segments for the named company.
    pub fn list_campaign_audience_segments(
        &self,
        company_slug: &str,
    ) -> Result<CampaignAudienceSegmentList> {
        self.call(
            Method::Get,
            &format!("{}/segments", contacts_path(company_slug)),
            NO_BODY,
        )
    }

    /// Create a company-owned segment from typed contact predicates.
    pub fn create_campaign_audience_segment(
        &self,
        company_slug: &str,
        request: &CampaignAudienceSegmentDraft,
    ) -> Result<CampaignAudienceSegment> {
        self.call(
            Method::Post,
            &format!("{}/segments", contacts_path(company_slug)),
            Some(request),
        )
    }

    /// List a company's typed contact field definitions.
    pub fn list_campaign_contact_fields(
        &self,
        company_slug: &str,
    ) -> Result<CampaignContactFieldList> {
        self.call(
            Method::Get,
            &format!("{}/fields", contacts_path(company_slug)),
            NO_BODY,
        )
    }

    /// Create a typed field for the named company's contacts.
    pub fn create_campaign_contact_field(
        &self,
        company_slug: &str,
        request: &CampaignContactField,
    ) -> Result<CampaignContactField> {
        self.call(
            Method::Post,
            &format!("{}/fields", contacts_path(company_slug)),
            Some(request),
        )
    }

    /// Save supplied profile fields without changing campaign email consent.
    pub fn upsert_campaign_contact_profile(
        &self,
        company_slug: &str,
        request: &CampaignContactProfileUpdate,
    ) -> Result<CampaignContactProfile> {
        self.call(Method::Put, &contacts_path(company_slug), Some(request))
    }

    /// Read a company-owned contact profile and its typed values.
    pub fn get_campaign_contact_profile(
        &self,
        company_slug: &str,
        profile_id: &str,
    ) -> Result<CampaignContactProfileDetail> {
        let path = format!(
            "{}/profiles/{}",
            contacts_path(company_slug),
            percent_encode(profile_id)
        );
        self.call(Method::Get, &path, NO_BODY)
    }

    /// Check current campaign email permission.
    pub fn check_campaign_email_permission(
        &self,
        request: &CampaignRecipient,
        company_slug: Option<&str>,
    ) -> Result<CampaignPermission> {
        let path = api_path(
            "/api/v1/admin/campaign-email-permissions/check".to_owned(),
            &[],
            company_slug,
        );
        self.call(Method::Post, &path, Some(request))
    }

    /// Record an existing verified campaign opt-in.
    pub fn confirm_campaign_email_permission(
        &self,
        request: &CampaignConfirmation,
        company_slug: Option<&str>,
    ) -> Result<CampaignPermission> {
        let path = api_path(
            "/api/v1/admin/campaign-email-permissions/confirm".to_owned(),
            &[],
            company_slug,
        );
        self.call(Method::Post, &path, Some(request))
    }

    /// Withdraw permission to send campaign email.
    pub fn withdraw_campaign_email_permission(
        &self,
        request: &CampaignRecipient,
        company_slug: Option<&str>,
    ) -> Result<CampaignPermission> {
        let path = api_path(
            "/api/v1/admin/campaign-email-permissions/withdraw".to_owned(),
            &[],
            company_slug,
        );
        self.call(Method::Post, &path, Some(request))
    }

    /// Publish an immutable campaign revision owned by the named data space.
    pub fn publish_owned_campaign_email_revision(
        &self,
        slug: &str,
        request: &PublishOwnedCampaignEmailRevisionRequest,
    ) -> Result<CampaignEmailRevision> {
        let path = format!(
            "/api/v1/data-spaces/{}/campaign-email-revisions",
            percent_encode(slug)
        );
        self.call(Method::Post, &path, Some(request))
    }

    /// Preview an exact published campaign revision in the named data space without sending.
    pub fn preview_owned_campaign_email_revision(
        &self,
        slug: &str,
        revision: &str,
        request: &PreviewOwnedCampaignEmailRevisionRequest,
    ) -> Result<CampaignRenderResult> {
        let path = format!(
            "/api/v1/data-spaces/{}/campaign-email-revisions/{}/preview",
            percent_encode(slug),
            percent_encode(revision),
        );
        self.call(Method::Post, &path, Some(request))
    }

    /// Preview and compile a new campaign email draft in the named data space without sending.
    pub fn preview_owned_campaign_email_draft(
        &self,
        slug: &str,
        request: &PreviewOwnedCampaignEmailDraftRequest,
    ) -> Result<CampaignDraftPreviewResult> {
        let path = format!(
            "/api/v1/data-spaces/{}/campaign-email-drafts/preview",
            percent_encode(slug),
        );
        self.call(Method::Post, &path, Some(request))
    }

    /// Connect the named data space to its email sending, replacing any earlier connection.
    pub fn set_sending_connection(
        &self,
        slug: &str,
        stream: SendingStream,
        request: &SendingConnectionRequest,
    ) -> Result<()> {
        self.call(
            Method::Put,
            &sending_connection_path(slug, stream),
            Some(request),
        )
    }

    /// Stop new sends for the named data space and stream. Repeating it is safe.
    pub fn remove_sending_connection(&self, slug: &str, stream: SendingStream) -> Result<()> {
        self.call(
            Method::Delete,
            &sending_connection_path(slug, stream),
            NO_BODY,
        )
    }

    /// Publish a trusted-build email campaign artifact.
    pub fn publish_campaign_email_revision(
        &self,
        request: &CampaignEmailRevisionPublishRequest,
        company_slug: Option<&str>,
    ) -> Result<CampaignEmailRevision> {
        let path = api_path(
            "/api/v1/admin/campaign-email-revisions".to_owned(),
            &[],
            company_slug,
        );
        self.call(Method::Post, &path, Some(request))
    }

    /// Read an exact email campaign artifact revision.
    pub fn read_campaign_email_revision(
        &self,
        revision: &str,
        company_slug: Option<&str>,
    ) -> Result<CampaignEmailRevision> {
        let path = api_path(
            format!(
                "/api/v1/admin/campaign-email-revisions/{}",
                percent_encode(revision)
            ),
            &[],
            company_slug,
        );
        self.call(Method::Get, &path, NO_BODY)
    }

    /// Render a published email campaign revision.
    pub fn render_campaign_email_revision(
        &self,
        revision: &str,
        request: &CampaignRenderRequest,
    ) -> Result<CampaignRenderResult> {
        let path = api_path(
            format!(
                "/api/v1/admin/campaign-email-revisions/{}/render",
                percent_encode(revision)
            ),
            &[],
            None,
        );
        self.call(Method::Post, &path, Some(request))
    }

    /// Preview a published email campaign revision without sending.
    pub fn preview_campaign_email_revision(
        &self,
        revision: &str,
        request: &CampaignRenderRequest,
        company_slug: Option<&str>,
    ) -> Result<CampaignRenderResult> {
        let path = api_path(
            format!(
                "/api/v1/admin/campaign-email-revisions/{}/preview",
                percent_encode(revision)
            ),
            &[],
            company_slug,
        );
        self.call(Method::Post, &path, Some(request))
    }

    /// Schedule a pinned campaign run.
    pub fn schedule_campaign_email_run(
        &self,
        request: &CampaignRunScheduleRequest,
        company_slug: Option<&str>,
    ) -> Result<CampaignRunStatus> {
        let path = api_path(
            "/api/v1/admin/campaign-email-runs".to_owned(),
            &[],
            company_slug,
        );
        self.call(Method::Post, &path, Some(request))
    }

    /// Inspect campaign run progress.
    pub fn get_campaign_email_run(
        &self,
        run_id: &str,
        company_slug: Option<&str>,
    ) -> Result<CampaignRunStatus> {
        let path = api_path(
            format!(
                "/api/v1/admin/campaign-email-runs/{}",
                percent_encode(run_id)
            ),
            &[],
            company_slug,
        );
        self.call(Method::Get, &path, NO_BODY)
    }

    /// Cancel pending campaign delivery.
    pub fn cancel_campaign_email_run(
        &self,
        run_id: &str,
        company_slug: Option<&str>,
    ) -> Result<CampaignRunStatus> {
        let path = api_path(
            format!(
                "/api/v1/admin/campaign-email-runs/{}/cancel",
                percent_encode(run_id)
            ),
            &[],
            company_slug,
        );
        self.call(Method::Post, &path, NO_BODY)
    }

    /// Configure a pinned welcome funnel.
    pub fn configure_campaign_welcome(
        &self,
        request: &CampaignWelcomeDefinition,
        company_slug: Option<&str>,
    ) -> Result<CampaignWelcomeState> {
        let path = api_path(
            "/api/v1/admin/campaign-email-welcome/definition".to_owned(),
            &[],
            company_slug,
        );
        self.call(Method::Put, &path, Some(request))
    }

    /// Pause or resume welcome funnel submissions.
    pub fn pause_campaign_welcome(
        &self,
        request: &CampaignWelcomePause,
        company_slug: Option<&str>,
    ) -> Result<CampaignWelcomeState> {
        let path = api_path(
            "/api/v1/admin/campaign-email-welcome/pause".to_owned(),
            &[],
            company_slug,
        );
        self.call(Method::Put, &path, Some(request))
    }

    /// Enter a contact with recorded opt-in evidence.
    pub fn record_campaign_welcome_signup(
        &self,
        request: &CampaignWelcomeSignup,
        company_slug: Option<&str>,
    ) -> Result<CampaignWelcomeEnrollment> {
        let path = api_path(
            "/api/v1/admin/campaign-email-welcome/confirmed-signup".to_owned(),
            &[],
            company_slug,
        );
        self.call(Method::Post, &path, Some(request))
    }

    /// Record first-party contact activation and exit the reminder.
    pub fn record_campaign_welcome_activation(
        &self,
        request: &CampaignWelcomeActivation,
        company_slug: Option<&str>,
    ) -> Result<CampaignWelcomeEnrollment> {
        let path = api_path(
            "/api/v1/admin/campaign-email-welcome/activation".to_owned(),
            &[],
            company_slug,
        );
        self.call(Method::Post, &path, Some(request))
    }

    /// Inspect a contact's welcome enrollment and delivery runs.
    pub fn get_campaign_welcome_enrollment(
        &self,
        contact_id: &str,
        company_slug: Option<&str>,
    ) -> Result<CampaignWelcomeEnrollment> {
        let path = api_path(
            format!(
                "/api/v1/admin/campaign-email-welcome/contacts/{}",
                percent_encode(contact_id)
            ),
            &[],
            company_slug,
        );
        self.call(Method::Get, &path, NO_BODY)
    }
}

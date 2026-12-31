//! Shared wire DTOs for hosted-app items, link collections and conditional reads.

use std::collections::HashMap;
use std::fmt;
use std::sync::{Arc, Mutex};

use serde::{Deserialize, Serialize};

use crate::api_path::{api_path, path_value};
use crate::app_models::AppUncertaintyModel;
use crate::app_plans::AppItemPlan;
use crate::app_steps_2_to_6::{
    AppApiKeysClient, AppEntitlementsClient, AppFeatureFlagsClient, AppImportsClient,
    AppInboxClient, AppJobsClient, AppPdfClient, AppSearchClient, AppTeamsClient,
    AppWebhooksClient, EntitlementCache,
};
use crate::application_token_verifier::{ApplicationTokenVerifier, ApplicationTokenVerifierConfig};
use crate::client::{CustdClient, decode, execute, json_request};
use crate::transport::{Method, is_secure_or_local_http};
use crate::wire::null_as_empty;
use crate::{
    AppAuditEventBatch, AppFileDownload, AppFileDownloadQuery, AppFileGrant, AppFileGrantRequest,
    AppFileIdempotencyLookupResponse, AppFileList, AppFileListQuery, AppFileQuotaRequest,
    AppFileRecord, AppFileReplaceOptions, AppFileUploadOptions, AppFileUsage,
    AppNotificationCancelRequest, AppNotificationCancelResult, AppNotificationDeliveryStatus,
    AppNotificationSendRequest, AppNotificationSendResult, AppNotificationTemplate,
    AppNotificationTemplateList, AppNotificationTemplatePreviewRequest,
    AppPrincipalAuthorityDecision, AppPrincipalAuthorityRequest, AppProcessingConfig,
    AppProcessingCreateJobRequest, AppProcessingJob, AppProcessingJobList,
    AppProcessingJobListQuery, AppProcessingMergeCandidatesRequest, AppProcessingStatus,
    AppProcessingUsage, AppProcessingUsageQuery, AppRealtimeGrant, AppRealtimeGrantRequest,
    AppRealtimePublishBatch, AppRealtimePublishResult, AppRealtimeStatus, AppSMSProviderView,
    AppUsageBatch, AppWriteResult, AuditEvent, AuditEventQuery, AuditEventsScope,
    AuditListResponse, BulkImportItem, BulkImportOptions, BulkImportResult, CapturedMessage,
    ClearCapturedMessagesResult, CreateAppNotificationTemplateRequest, Error,
    ListCapturedMessagesChannel, ListCapturedMessagesResponse, MeasurementProject,
    MeasurementSeriesCreateRequest, MeasurementTargetCreateRequest, OrgAuditListResponse,
    ProjectEstimateList, RenderedAppNotificationTemplate, Result, UpdateAppProcessingConfigRequest,
    UpsertAppSMSProviderRequest, UsageResponse,
};

pub const APP_ITEM_KIND_MEASUREMENT_PROJECT: &str = "measurement_project";
pub const APP_ITEM_KIND_LINK_COLLECTION: &str = "link_collection";
pub const APP_ITEM_KIND_UNCERTAINTY_MODEL: &str = "uncertainty_model";

/// Options for a read: `item` reads one entry of a presented link collection; `if_none_match`
/// is the ETag of the last read.
#[derive(Debug, Clone, Default)]
pub struct AppReadOptions {
    pub item: Option<String>,
    pub if_none_match: Option<String>,
}

#[derive(Debug, Clone, Default, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AppItemCreate {
    /// [`APP_ITEM_KIND_MEASUREMENT_PROJECT`] or [`APP_ITEM_KIND_LINK_COLLECTION`].
    pub kind: String,
    /// How long the item may go unchanged before it is deleted; default 7 days.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub idle_expiry_seconds: Option<i64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub measurement_project: Option<AppMeasurementProjectCreate>,
}

/// The project a measurement item wraps. Custd chooses its project code.
#[derive(Debug, Clone, Serialize)]
pub struct AppMeasurementProjectCreate {
    pub kind: String,
    pub name: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub description: Option<String>,
    pub series: Vec<MeasurementSeriesCreateRequest>,
    pub target: MeasurementTargetCreateRequest,
}

/// A new item and its two link tokens, each shown only this once.
#[derive(Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppItemCreated {
    pub item: AppItemRead,
    pub owner_token: String,
    pub share_token: String,
}

/// An item with its kind's content. Links are listed for an owner link only.
#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppItemRead {
    pub item: AppItem,
    #[serde(default, deserialize_with = "null_as_empty")]
    pub links: Vec<AppItemLink>,
    pub measurement_project: Option<MeasurementProject>,
    pub estimates: Option<ProjectEstimateList>,
    pub link_collection: Option<AppLinkCollection>,
    #[serde(default)]
    pub plan: Option<AppItemPlan>,
    pub uncertainty_model: Option<AppUncertaintyModel>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppItem {
    pub item_uuid: String,
    pub kind: String,
    /// `owner` or `share`: what the presented link, or the signed-in owner, may do.
    pub role: String,
    /// `unowned`, `yours` or `other`: whether the signed-in caller owns it.
    pub ownership: String,
    pub version: i64,
    pub idle_expiry_seconds: i64,
    pub updated_at: String,
    pub expires_at: String,
}

/// One item of "my items", with its kind's name and short status.
#[derive(Debug, Clone, Deserialize)]
pub struct AppItemSummary {
    #[serde(flatten)]
    pub item: AppItem,
    /// The project's or model's name; empty for a link collection.
    pub name: String,
    /// The project's status; empty for a link collection or a model.
    pub status: String,
}

/// "My items": at most 200, most recently changed first.
#[derive(Debug, Clone, Deserialize)]
pub struct AppItemList {
    #[serde(default, deserialize_with = "null_as_empty")]
    pub items: Vec<AppItemSummary>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppItemLink {
    pub link_uuid: String,
    pub role: String,
    pub created_at: String,
}

#[derive(Debug, Clone, Deserialize)]
pub struct AppLinkCollection {
    #[serde(default, deserialize_with = "null_as_empty")]
    pub entries: Vec<AppLinkCollectionEntry>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppLinkCollectionEntry {
    pub entry_uuid: String,
    pub item_uuid: String,
    pub kind: String,
    pub position: i64,
    pub created_at: String,
}

/// A link with its new token, shown only this once.
#[derive(Clone, Deserialize)]
pub struct AppItemLinkRotated {
    pub link: AppItemLink,
    pub token: String,
}

impl fmt::Debug for AppItemCreated {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.debug_struct("AppItemCreated")
            .field("item", &self.item)
            .field("owner_token", &"<redacted>")
            .field("share_token", &"<redacted>")
            .finish()
    }
}

impl fmt::Debug for AppItemLinkRotated {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.debug_struct("AppItemLinkRotated")
            .field("link", &self.link)
            .field("token", &"<redacted>")
            .finish()
    }
}

/// Request to check online authority for one application access token (`POST /oauth/authority-check`).
///
/// The access token is redacted from [`fmt::Debug`]; never log it.
#[derive(Clone, PartialEq, Eq, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ApplicationAuthorityRequest {
    pub access_token: String,
}

impl fmt::Debug for ApplicationAuthorityRequest {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.debug_struct("ApplicationAuthorityRequest")
            .field("access_token", &"<redacted>")
            .finish()
    }
}

/// Online authority decision for an application access token, including HTTP-200 denial.
///
/// Does not replace offline signature, issuer, audience, group, or expiry checks.
#[derive(Debug, Clone, PartialEq, Eq, Default, Serialize, Deserialize)]
pub struct ApplicationAuthorityDecision {
    pub authorized: bool,
    pub reason: String,
}

/// Server-side application façade returned by [`CustdClient::app`].
///
/// Groups the application runtime's environment identity, files, notifications, realtime live
/// updates, document processing, audit, usage, online authority checks, and offline token
/// verifier behind one entry point.
#[derive(Debug, Clone)]
pub struct AppClient {
    client: CustdClient,
    environment_id: Option<String>,
    issuer: Option<String>,
    application_audience: Option<String>,
    application_native_audience: Option<String>,
    entitlements_cache: EntitlementCache,
}

impl CustdClient {
    /// Returns an [`AppClient`] façade grouping the server-side application capabilities
    /// (`files`, `notifications`, `realtime`, `processing`, `audit`, `usage`, authority checks,
    /// and offline token `verifier`).
    pub fn app(&self) -> AppClient {
        AppClient::new(self.clone())
    }

    /// Checks current online authority for an application access token (`POST /oauth/authority-check`).
    ///
    /// Uses ONLY the supplied application access token as the `Authorization: Bearer` credential.
    /// Never mints or forwards this client's machine or static token.
    pub fn check_application_authority(
        &self,
        request: &ApplicationAuthorityRequest,
    ) -> Result<ApplicationAuthorityDecision> {
        if request.access_token.trim().is_empty() {
            return Err(Error::InvalidInput(
                "application access token is required".to_owned(),
            ));
        }
        if !is_secure_or_local_http(self.base_url()) {
            return Err(Error::InvalidInput(
                "base URL must use https unless it targets localhost".to_owned(),
            ));
        }

        let headers = vec![("Authorization", format!("Bearer {}", request.access_token))];
        let http_request = json_request(
            Method::Post,
            format!("{}/oauth/authority-check", self.base_url()),
            headers,
            Some(request),
        )?;
        let response = execute(self.transport.as_ref(), &http_request)?;

        #[derive(Deserialize)]
        struct WireAuthorityDecision {
            authorized: Option<bool>,
            reason: Option<String>,
        }
        let wire: WireAuthorityDecision = decode(&response.body)?;
        let (Some(authorized), Some(reason)) = (wire.authorized, wire.reason) else {
            return Err(Error::InvalidResponse(
                "application authority decision requires authorized and reason".to_owned(),
            ));
        };
        Ok(ApplicationAuthorityDecision { authorized, reason })
    }
}

impl AppClient {
    pub(crate) fn new(client: CustdClient) -> Self {
        let environment_id = client.environment().map(|env| env.environment_id.clone());
        let issuer = client.environment().and_then(|env| env.issuer.clone());
        let application_audience = client
            .environment()
            .and_then(|env| env.application_audience.clone());
        let application_native_audience = client
            .environment()
            .and_then(|env| env.application_native_audience.clone());
        Self {
            client,
            environment_id,
            issuer,
            application_audience,
            application_native_audience,
            entitlements_cache: Arc::new(Mutex::new(HashMap::new())),
        }
    }

    /// Returns the Custd project environment UUID configured on this client, if any.
    pub fn environment_id(&self) -> Option<&str> {
        self.environment_id.as_deref()
    }

    /// Returns the optional native-app OAuth audience configured on this client, if any.
    pub fn application_native_audience(&self) -> Option<&str> {
        self.application_native_audience.as_deref()
    }

    /// Overrides the environment UUID used by [`AppClient::environment_id`], [`AppClient::audit`],
    /// and [`AppClient::verifier`].
    pub fn with_environment_id(mut self, environment_id: impl Into<String>) -> Self {
        let trimmed = environment_id.into().trim().to_owned();
        self.environment_id = (!trimmed.is_empty()).then_some(trimmed);
        self
    }

    /// Overrides the sign-in issuer URL used by [`AppClient::verifier`].
    pub fn with_issuer(mut self, issuer: impl Into<String>) -> Self {
        let trimmed = issuer.into().trim().to_owned();
        self.issuer = (!trimmed.is_empty()).then_some(trimmed);
        self
    }

    /// Overrides the application carrier audience used by [`AppClient::verifier`].
    pub fn with_application_audience(mut self, audience: impl Into<String>) -> Self {
        let trimmed = audience.into().trim().to_owned();
        self.application_audience = (!trimmed.is_empty()).then_some(trimmed);
        self
    }

    /// Overrides the native-app OAuth audience reported by [`AppClient::application_native_audience`].
    pub fn with_application_native_audience(mut self, audience: impl Into<String>) -> Self {
        let trimmed = audience.into().trim().to_owned();
        self.application_native_audience = (!trimmed.is_empty()).then_some(trimmed);
        self
    }

    /// Private organisation files, signed download grants, bulk imports, and storage quotas.
    pub fn files(&self) -> AppFilesClient {
        AppFilesClient {
            client: self.client.clone(),
        }
    }

    /// Application notifications, templates, previews, delivery status, and SMS provider config.
    pub fn notifications(&self) -> AppNotificationsClient {
        AppNotificationsClient {
            client: self.client.clone(),
        }
    }

    /// Server-side realtime channel publishing, client listen-only grants, and live status.
    pub fn realtime(&self) -> AppRealtimeClient {
        AppRealtimeClient {
            client: self.client.clone(),
        }
    }

    /// Asset processing jobs, configuration, candidate merges, status, and monthly usage.
    pub fn processing(&self) -> AppProcessingClient {
        AppProcessingClient {
            client: self.client.clone(),
        }
    }

    /// App audit event recording and audit log queries.
    pub fn audit(&self) -> AppAuditClient {
        AppAuditClient {
            client: self.client.clone(),
            environment_id: self.environment_id.clone(),
        }
    }

    /// App usage metering and reconciled usage reads.
    pub fn usage(&self) -> AppUsageClient {
        AppUsageClient {
            client: self.client.clone(),
            environment_id: self.environment_id.clone(),
        }
    }

    /// Organisation members, invitations, roles, and principal memberships.
    pub fn teams(&self) -> AppTeamsClient {
        AppTeamsClient {
            client: self.client.clone(),
            environment_id: self.environment_id.clone(),
        }
    }

    /// Customer API keys for organisations.
    pub fn api_keys(&self) -> AppApiKeysClient {
        AppApiKeysClient {
            client: self.client.clone(),
            environment_id: self.environment_id.clone(),
        }
    }

    /// Plans, org subscriptions, and cached fail-open entitlement checks.
    pub fn entitlements(&self) -> AppEntitlementsClient {
        AppEntitlementsClient {
            client: self.client.clone(),
            environment_id: self.environment_id.clone(),
            cache: Arc::clone(&self.entitlements_cache),
        }
    }

    /// Environment feature flags and per-organisation evaluation.
    pub fn feature_flags(&self) -> AppFeatureFlagsClient {
        AppFeatureFlagsClient {
            client: self.client.clone(),
            environment_id: self.environment_id.clone(),
        }
    }

    /// Unified notification centre dispatch, in-app inbox, and preferences.
    pub fn inbox(&self) -> AppInboxClient {
        AppInboxClient {
            client: self.client.clone(),
            environment_id: self.environment_id.clone(),
        }
    }

    /// Customer outbound webhooks and delivery replay.
    pub fn webhooks(&self) -> AppWebhooksClient {
        AppWebhooksClient {
            client: self.client.clone(),
            environment_id: self.environment_id.clone(),
        }
    }

    /// Durable background jobs.
    pub fn jobs(&self) -> AppJobsClient {
        AppJobsClient {
            client: self.client.clone(),
            environment_id: self.environment_id.clone(),
        }
    }

    /// Permission-filtered org-scoped full-text search.
    pub fn search(&self) -> AppSearchClient {
        AppSearchClient {
            client: self.client.clone(),
            environment_id: self.environment_id.clone(),
        }
    }

    /// CSV import staging, mapping, patching, commit/undo, and formula-safe export.
    pub fn imports(&self) -> AppImportsClient {
        AppImportsClient {
            client: self.client.clone(),
            environment_id: self.environment_id.clone(),
        }
    }

    /// Versioned HTML-to-PDF templates and rendering.
    pub fn pdf(&self) -> AppPdfClient {
        AppPdfClient {
            client: self.client.clone(),
            environment_id: self.environment_id.clone(),
        }
    }

    /// Checks online authority for an application access token (`POST /oauth/authority-check`).
    ///
    /// Uses ONLY the supplied application token and never mints or sends the server's own token.
    pub fn check_application_authority(
        &self,
        request: &ApplicationAuthorityRequest,
    ) -> Result<ApplicationAuthorityDecision> {
        self.client.check_application_authority(request)
    }

    /// Checks a principal's authority in an organisation for the named application
    /// (`POST /api/v1/admin/apps/{slug}/principal-authority`).
    pub fn check_principal_authority(
        &self,
        slug: &str,
        request: &AppPrincipalAuthorityRequest,
    ) -> Result<AppPrincipalAuthorityDecision> {
        self.client.check_app_principal_authority(slug, request)
    }

    /// Checks a principal's authority in the client's configured environment
    /// (`POST /api/v1/admin/environments/{environmentId}/principal-authority`).
    pub fn check_environment_principal_authority(
        &self,
        request: &AppPrincipalAuthorityRequest,
    ) -> Result<AppPrincipalAuthorityDecision> {
        let Some(env_id) = self.environment_id.as_deref() else {
            return Err(Error::InvalidInput(
                "environment_id is required for environment principal authority check".to_owned(),
            ));
        };
        self.client
            .check_environment_principal_authority(env_id, request)
    }

    /// Builds an offline [`ApplicationTokenVerifier`] from the client's configured `issuer`,
    /// `application_audience`, and `environment_id` (populated by [`CustdClient::from_environment`]
    /// or [`AppClient::with_issuer`] / [`AppClient::with_application_audience`] /
    /// [`AppClient::with_environment_id`]).
    pub fn verifier(&self) -> Result<ApplicationTokenVerifier> {
        let mut missing = Vec::new();
        if self.issuer.as_deref().unwrap_or("").is_empty() {
            missing.push("CUSTD_ISSUER");
        }
        if self
            .application_audience
            .as_deref()
            .unwrap_or("")
            .is_empty()
        {
            missing.push("CUSTD_APPLICATION_AUDIENCE");
        }
        if self.environment_id.as_deref().unwrap_or("").is_empty() {
            missing.push("CUSTD_ENVIRONMENT_ID");
        }
        if !missing.is_empty() {
            return Err(Error::InvalidInput(format!(
                "application token verifier requires: {}",
                missing.join(", ")
            )));
        }

        self.verifier_with_config(ApplicationTokenVerifierConfig {
            issuer: self.issuer.clone().unwrap_or_default(),
            audience: self.application_audience.clone().unwrap_or_default(),
            environment_id: self.environment_id.clone().unwrap_or_default(),
            ..ApplicationTokenVerifierConfig::default()
        })
    }

    /// Builds an offline [`ApplicationTokenVerifier`] with an explicit configuration, sharing this
    /// client's underlying transport (so tests using [`crate::testing::FakeCustd`] work offline).
    pub fn verifier_with_config(
        &self,
        config: ApplicationTokenVerifierConfig,
    ) -> Result<ApplicationTokenVerifier> {
        ApplicationTokenVerifier::with_transport(config, Arc::clone(&self.client.transport))
            .map_err(Error::from)
    }
}

/// Private organisation files façade returned by [`AppClient::files`].
#[derive(Debug, Clone)]
pub struct AppFilesClient {
    client: CustdClient,
}

impl AppFilesClient {
    pub fn upload(
        &self,
        org_id: &str,
        content: &[u8],
        options: &AppFileUploadOptions<'_>,
    ) -> Result<AppFileRecord> {
        self.client.upload_file(org_id, content, options)
    }

    pub fn replace_content(
        &self,
        org_id: &str,
        file_id: &str,
        content: &[u8],
        options: &AppFileReplaceOptions<'_>,
    ) -> Result<AppFileRecord> {
        self.client
            .replace_file_content(org_id, file_id, content, options)
    }

    pub fn list(&self, org_id: &str, query: &AppFileListQuery) -> Result<AppFileList> {
        self.client.list_files(org_id, query)
    }

    pub fn get(&self, org_id: &str, file_id: &str) -> Result<AppFileRecord> {
        self.client.get_file(org_id, file_id)
    }

    pub fn delete(&self, org_id: &str, file_id: &str) -> Result<()> {
        self.client.delete_file(org_id, file_id)
    }

    pub fn create_download_grant(
        &self,
        org_id: &str,
        file_id: &str,
        request: &AppFileGrantRequest,
    ) -> Result<AppFileGrant> {
        self.client.create_download_grant(org_id, file_id, request)
    }

    /// Downloads a file using a signed grant token through this client's transport (without
    /// attaching a bearer token).
    pub fn download(
        &self,
        grant_token: &str,
        query: &AppFileDownloadQuery,
    ) -> Result<AppFileDownload> {
        let path = api_path(
            format!("/api/v1/files/downloads/{}", path_value(grant_token)?),
            &[
                ("organisationId", query.organisation_id.clone()),
                ("environmentId", query.environment_id.clone()),
            ],
            None,
        );
        let response = self.client.fetch_unauthenticated(&path)?;
        AppFileDownload::read(response)
    }

    pub fn lookup_idempotency_keys(
        &self,
        org_id: &str,
        keys: &[String],
    ) -> Result<AppFileIdempotencyLookupResponse> {
        self.client.lookup_idempotency_keys(org_id, keys)
    }

    pub fn bulk_import(
        &self,
        org_id: &str,
        items: &[BulkImportItem],
        options: &BulkImportOptions,
    ) -> Result<BulkImportResult> {
        self.client.bulk_import_files(org_id, items, options)
    }

    pub fn get_usage(&self, org_id: &str) -> Result<AppFileUsage> {
        self.client.get_file_usage(org_id)
    }

    pub fn set_quota(&self, org_id: &str, request: &AppFileQuotaRequest) -> Result<AppFileUsage> {
        self.client.set_file_quota(org_id, request)
    }

    pub fn export_organisation(&self, org_id: &str) -> Result<AppFileDownload> {
        self.client.export_organisation_files(org_id)
    }
}

/// Application notifications façade returned by [`AppClient::notifications`].
#[derive(Debug, Clone)]
pub struct AppNotificationsClient {
    client: CustdClient,
}

impl AppNotificationsClient {
    pub fn send(
        &self,
        slug: &str,
        request: &AppNotificationSendRequest,
    ) -> Result<AppNotificationSendResult> {
        self.client.send_app_notification(slug, request)
    }

    pub fn cancel(
        &self,
        slug: &str,
        request: &AppNotificationCancelRequest,
    ) -> Result<AppNotificationCancelResult> {
        self.client.cancel_app_notification(slug, request)
    }

    pub fn get_status(
        &self,
        slug: &str,
        source_key: &str,
    ) -> Result<AppNotificationDeliveryStatus> {
        self.client.get_app_notification_status(slug, source_key)
    }

    pub fn create_template(
        &self,
        slug: &str,
        request: &CreateAppNotificationTemplateRequest,
    ) -> Result<AppNotificationTemplate> {
        self.client.create_app_notification_template(slug, request)
    }

    pub fn list_templates(&self, slug: &str) -> Result<AppNotificationTemplateList> {
        self.client.list_app_notification_templates(slug)
    }

    pub fn get_template(
        &self,
        slug: &str,
        template_key: &str,
        version: Option<i64>,
    ) -> Result<AppNotificationTemplate> {
        self.client
            .get_app_notification_template(slug, template_key, version)
    }

    pub fn get_template_version(
        &self,
        slug: &str,
        template_key: &str,
        version: i64,
    ) -> Result<AppNotificationTemplate> {
        self.client
            .get_app_notification_template_version(slug, template_key, version)
    }

    pub fn preview_template(
        &self,
        slug: &str,
        request: &AppNotificationTemplatePreviewRequest,
    ) -> Result<RenderedAppNotificationTemplate> {
        self.client.preview_app_notification_template(slug, request)
    }

    pub fn preview_template_by_key(
        &self,
        slug: &str,
        template_key: &str,
        request: &AppNotificationTemplatePreviewRequest,
    ) -> Result<RenderedAppNotificationTemplate> {
        self.client
            .preview_app_notification_template_by_key(slug, template_key, request)
    }

    pub fn get_sms_provider(&self, slug: &str) -> Result<AppSMSProviderView> {
        self.client.get_app_sms_provider(slug)
    }

    pub fn upsert_sms_provider(
        &self,
        environment_id: &str,
        request: &UpsertAppSMSProviderRequest,
    ) -> Result<AppSMSProviderView> {
        self.client.upsert_app_sms_provider(environment_id, request)
    }

    pub fn list_captured_messages(
        &self,
        environment_id: &str,
        channel: Option<ListCapturedMessagesChannel>,
        recipient: Option<&str>,
        since: Option<&str>,
        limit: Option<i64>,
    ) -> Result<ListCapturedMessagesResponse> {
        self.client
            .list_captured_messages(environment_id, channel, recipient, since, limit)
    }

    pub fn get_captured_message(
        &self,
        environment_id: &str,
        message_id: &str,
    ) -> Result<CapturedMessage> {
        self.client.get_captured_message(environment_id, message_id)
    }

    pub fn clear_captured_messages(
        &self,
        environment_id: &str,
    ) -> Result<ClearCapturedMessagesResult> {
        self.client.clear_captured_messages(environment_id)
    }
}

/// Application realtime live-updates façade returned by [`AppClient::realtime`].
#[derive(Debug, Clone)]
pub struct AppRealtimeClient {
    client: CustdClient,
}

impl AppRealtimeClient {
    pub fn publish_changes(
        &self,
        slug: &str,
        batch: &AppRealtimePublishBatch,
    ) -> Result<AppRealtimePublishResult> {
        self.client.publish_app_realtime_changes(slug, batch)
    }

    pub fn create_grant(
        &self,
        slug: &str,
        request: &AppRealtimeGrantRequest,
    ) -> Result<AppRealtimeGrant> {
        self.client.create_app_realtime_grant(slug, request)
    }

    pub fn get_status(&self, slug: &str) -> Result<AppRealtimeStatus> {
        self.client.get_app_realtime_status(slug)
    }
}

/// Application document/asset processing façade returned by [`AppClient::processing`].
#[derive(Debug, Clone)]
pub struct AppProcessingClient {
    client: CustdClient,
}

impl AppProcessingClient {
    pub fn get_config(&self, slug: &str) -> Result<AppProcessingConfig> {
        self.client.get_app_processing_config(slug)
    }

    pub fn update_config(
        &self,
        slug: &str,
        request: &UpdateAppProcessingConfigRequest,
    ) -> Result<AppProcessingConfig> {
        self.client.update_app_processing_config(slug, request)
    }

    pub fn create_job(
        &self,
        slug: &str,
        request: &AppProcessingCreateJobRequest,
    ) -> Result<AppProcessingJob> {
        self.client.create_app_processing_job(slug, request)
    }

    pub fn list_jobs(
        &self,
        slug: &str,
        query: &AppProcessingJobListQuery,
    ) -> Result<AppProcessingJobList> {
        self.client.list_app_processing_jobs(slug, query)
    }

    pub fn get_job(
        &self,
        slug: &str,
        job_id: &str,
        organisation_id: &str,
    ) -> Result<AppProcessingJob> {
        self.client
            .get_app_processing_job(slug, job_id, organisation_id)
    }

    pub fn merge_candidates(
        &self,
        slug: &str,
        request: &AppProcessingMergeCandidatesRequest,
    ) -> Result<AppProcessingJob> {
        self.client.merge_app_processing_candidates(slug, request)
    }

    pub fn get_status(&self, slug: &str) -> Result<AppProcessingStatus> {
        self.client.get_app_processing_status(slug)
    }

    pub fn get_usage(
        &self,
        slug: &str,
        query: &AppProcessingUsageQuery,
    ) -> Result<AppProcessingUsage> {
        self.client.get_app_processing_usage(slug, query)
    }
}

/// Application audit façade returned by [`AppClient::audit`].
#[derive(Debug, Clone)]
pub struct AppAuditClient {
    client: CustdClient,
    environment_id: Option<String>,
}

impl AppAuditClient {
    pub fn record_events(&self, slug: &str, batch: &AppAuditEventBatch) -> Result<AppWriteResult> {
        self.client.record_app_audit_events(slug, batch)
    }

    pub fn record_environment_events(&self, batch: &AppAuditEventBatch) -> Result<AppWriteResult> {
        let Some(env_id) = self.environment_id.as_deref() else {
            return Err(Error::InvalidInput(
                "environment_id is required for environment audit events".to_owned(),
            ));
        };
        self.client.record_environment_audit_events(env_id, batch)
    }

    /// Lists audit events, defaulting `query.environment_id` to this client's environment UUID
    /// when unset.
    pub fn list_events(
        &self,
        query: &AuditEventQuery,
        company_slug: Option<&str>,
    ) -> Result<AuditListResponse> {
        let mut effective = query.clone();
        if effective.environment_id.is_none() {
            effective.environment_id = self.environment_id.clone();
        }
        self.client.list_audit_events(&effective, company_slug)
    }

    pub fn get_event(
        &self,
        event_id: &str,
        scope: Option<AuditEventsScope>,
        company_slug: Option<&str>,
    ) -> Result<AuditEvent> {
        self.client.get_audit_event(event_id, scope, company_slug)
    }

    pub fn list_org_events(
        &self,
        organisation_id: &str,
        actor_subject: Option<&str>,
        action: Option<&str>,
        resource_type: Option<&str>,
        limit: Option<i64>,
    ) -> Result<OrgAuditListResponse> {
        let Some(env_id) = self.environment_id.as_deref() else {
            return Err(Error::InvalidInput(
                "environment_id is required for org audit events".to_owned(),
            ));
        };
        self.client.list_environment_org_audit_events(
            env_id,
            organisation_id,
            actor_subject,
            action,
            resource_type,
            limit,
        )
    }
}

/// Application usage façade returned by [`AppClient::usage`].
#[derive(Debug, Clone)]
pub struct AppUsageClient {
    client: CustdClient,
    environment_id: Option<String>,
}

impl AppUsageClient {
    pub fn record(&self, slug: &str, batch: &AppUsageBatch) -> Result<AppWriteResult> {
        self.client.record_app_usage(slug, batch)
    }

    pub fn record_environment(&self, batch: &AppUsageBatch) -> Result<AppWriteResult> {
        let Some(env_id) = self.environment_id.as_deref() else {
            return Err(Error::InvalidInput(
                "environment_id is required for environment usage".to_owned(),
            ));
        };
        self.client.record_environment_usage(env_id, batch)
    }

    pub fn list(
        &self,
        meter: Option<&str>,
        start: Option<&str>,
        end: Option<&str>,
        limit: Option<i64>,
        company_slug: Option<&str>,
    ) -> Result<UsageResponse> {
        self.client
            .list_usage(meter, start, end, limit, company_slug)
    }

    pub fn get_current_tenant(
        &self,
        meter: Option<&str>,
        start: Option<&str>,
        end: Option<&str>,
        limit: Option<i64>,
        company_slug: Option<&str>,
    ) -> Result<UsageResponse> {
        self.client
            .get_current_tenant_usage(meter, start, end, limit, company_slug)
    }
}

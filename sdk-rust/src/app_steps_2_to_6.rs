//! Ergonomic Steps 2–6 sub-clients exposed on [`crate::AppClient`].

use std::collections::HashMap;
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use crate::client::CustdClient;
use crate::{
    AppPlan, AppPlanListResponse, CommitCSVImportRequest, CommitResult, CreateCSVImportRequest,
    CreateKeyRequest, CreateWebhookRequest, CreateWebhookResponse, CreatedKeyResponse, DurableJob,
    EmitWebhookRequest, EmitWebhookResponse, EnqueueJobRequest, EntitlementCheckRequest,
    EntitlementCheckResponse, Error, FeatureFlag, FeatureFlagListResponse, ImportDetail,
    ImportSummary, InboxResponse, IndexSearchDocumentsRequest, IndexSearchDocumentsResponse,
    KeyListResponse, ListDeliveriesResponse, ListDurableJobsStatus, ListJobsResponse,
    ListPDFTemplatesResponse, ListWebhooksResponse, MarkAllReadRequest, MarkAllReadResult,
    MarkReadResult, NotificationPreferences, NotifyRequest, NotifyResult, OrgFeatureFlagsResponse,
    OrgInvitationCreateRequest, OrgInvitationCreated, OrgMemberListResponse,
    OrgMemberRolesResponse, OrgMemberRolesUpdateRequest, OrgPlanView, PatchCSVRowsRequest,
    PrincipalOrganisationsResponse, ProcessingCsvExportRequest, ProcessingCsvExportResult,
    PublishPDFTemplateRequest, QueryResult, RenderPDFRequest, RenderPDFResponse, Result,
    RotateSigningSecretRequest, SearchQueryRequest, SigningSecretResponse, TemplateRecord,
    UndoResult, UpdateCSVMappingRequest, UpdatePreferencesRequest, UpdateWebhookRequest,
    UpdateWebhookResponse, UpsertFeatureFlagRequest, UpsertOrgPlanRequest, UpsertPlanRequest,
    VerifyKeyRequest, VerifyKeyResponse, WebhookDelivery,
};

fn require_env<'a>(environment_id: &'a Option<String>, op: &str) -> Result<&'a str> {
    match environment_id.as_deref() {
        Some(id) if !id.trim().is_empty() => Ok(id),
        _ => Err(Error::InvalidInput(format!(
            "environment_id is required for {op}"
        ))),
    }
}

/// Organisation members, invitations, roles, and principal memberships.
#[derive(Debug, Clone)]
pub struct AppTeamsClient {
    pub(crate) client: CustdClient,
    pub(crate) environment_id: Option<String>,
}

impl AppTeamsClient {
    pub fn list_members(&self, organisation_id: &str) -> Result<OrgMemberListResponse> {
        let env_id = require_env(&self.environment_id, "teams.list_members")?;
        self.client
            .list_environment_org_members(env_id, organisation_id)
    }

    pub fn create_invitation(
        &self,
        organisation_id: &str,
        request: &OrgInvitationCreateRequest,
    ) -> Result<OrgInvitationCreated> {
        let env_id = require_env(&self.environment_id, "teams.create_invitation")?;
        self.client
            .create_environment_org_invitation(env_id, organisation_id, request)
    }

    /// `actor_subject` is the signed-in person acting: Custd refuses a server that names nobody.
    pub fn revoke_invitation(
        &self,
        organisation_id: &str,
        invitation_id: &str,
        actor_subject: &str,
    ) -> Result<()> {
        let env_id = require_env(&self.environment_id, "teams.revoke_invitation")?;
        self.client.revoke_environment_org_invitation(
            env_id,
            organisation_id,
            invitation_id,
            Some(actor_subject),
        )
    }

    pub fn update_member_roles(
        &self,
        organisation_id: &str,
        membership_id: &str,
        request: &OrgMemberRolesUpdateRequest,
    ) -> Result<OrgMemberRolesResponse> {
        let env_id = require_env(&self.environment_id, "teams.update_member_roles")?;
        self.client.update_environment_org_member_roles(
            env_id,
            organisation_id,
            membership_id,
            request,
        )
    }

    /// `actor_subject` is the signed-in person acting: Custd refuses a server that names nobody.
    pub fn remove_member(
        &self,
        organisation_id: &str,
        membership_id: &str,
        actor_subject: &str,
    ) -> Result<()> {
        let env_id = require_env(&self.environment_id, "teams.remove_member")?;
        self.client.remove_environment_org_member(
            env_id,
            organisation_id,
            membership_id,
            Some(actor_subject),
        )
    }

    pub fn list_principal_organisations(
        &self,
        subject: &str,
    ) -> Result<PrincipalOrganisationsResponse> {
        let env_id = require_env(&self.environment_id, "teams.list_principal_organisations")?;
        self.client
            .list_environment_principal_organisations(env_id, subject)
    }
}

/// Customer API keys for organisations.
#[derive(Debug, Clone)]
pub struct AppApiKeysClient {
    pub(crate) client: CustdClient,
    pub(crate) environment_id: Option<String>,
}

impl AppApiKeysClient {
    pub fn create(
        &self,
        organisation_id: &str,
        request: &CreateKeyRequest,
    ) -> Result<CreatedKeyResponse> {
        let env_id = require_env(&self.environment_id, "api_keys.create")?;
        self.client
            .create_environment_org_api_key(env_id, organisation_id, request)
    }

    pub fn list(&self, organisation_id: &str) -> Result<KeyListResponse> {
        let env_id = require_env(&self.environment_id, "api_keys.list")?;
        self.client
            .list_environment_org_api_keys(env_id, organisation_id)
    }

    /// `actor_subject` is the signed-in person acting: Custd refuses a server that names nobody.
    pub fn revoke(&self, organisation_id: &str, key_id: &str, actor_subject: &str) -> Result<()> {
        let env_id = require_env(&self.environment_id, "api_keys.revoke")?;
        self.client.revoke_environment_org_api_key(
            env_id,
            organisation_id,
            key_id,
            Some(actor_subject),
        )
    }

    pub fn verify(&self, raw_key: &str) -> Result<VerifyKeyResponse> {
        let env_id = require_env(&self.environment_id, "api_keys.verify")?;
        self.client.verify_environment_api_key(
            env_id,
            &VerifyKeyRequest {
                key: raw_key.to_owned(),
            },
        )
    }
}

const MAX_CACHED_ENTITLEMENTS: usize = 10_000;

#[derive(Debug, Clone)]
pub(crate) struct EntitlementCacheEntry {
    pub(crate) response: EntitlementCheckResponse,
    pub(crate) expires_at: Instant,
}

pub(crate) type EntitlementCache = Arc<Mutex<HashMap<String, EntitlementCacheEntry>>>;

/// Plans, org subscriptions, and cached entitlement checks.
#[derive(Debug, Clone)]
pub struct AppEntitlementsClient {
    pub(crate) client: CustdClient,
    pub(crate) environment_id: Option<String>,
    pub(crate) cache: EntitlementCache,
}

impl AppEntitlementsClient {
    pub fn list_plans(&self) -> Result<AppPlanListResponse> {
        let env_id = require_env(&self.environment_id, "entitlements.list_plans")?;
        self.client.list_environment_plans(env_id)
    }

    pub fn upsert_plan(&self, plan_key: &str, request: &UpsertPlanRequest) -> Result<AppPlan> {
        let env_id = require_env(&self.environment_id, "entitlements.upsert_plan")?;
        self.client
            .upsert_environment_plan(env_id, plan_key, request)
    }

    pub fn delete_plan(&self, plan_key: &str) -> Result<()> {
        let env_id = require_env(&self.environment_id, "entitlements.delete_plan")?;
        self.client.delete_environment_plan(env_id, plan_key)
    }

    pub fn get_org_plan(&self, organisation_id: &str) -> Result<OrgPlanView> {
        let env_id = require_env(&self.environment_id, "entitlements.get_org_plan")?;
        self.client
            .get_environment_org_plan(env_id, organisation_id)
    }

    pub fn upsert_org_plan(
        &self,
        organisation_id: &str,
        request: &UpsertOrgPlanRequest,
    ) -> Result<OrgPlanView> {
        let env_id = require_env(&self.environment_id, "entitlements.upsert_org_plan")?;
        self.client
            .upsert_environment_org_plan(env_id, organisation_id, request)
    }

    pub fn check(
        &self,
        organisation_id: &str,
        request: &EntitlementCheckRequest,
    ) -> Result<EntitlementCheckResponse> {
        let env_id = require_env(&self.environment_id, "entitlements.check")?;
        self.client
            .check_environment_org_entitlement(env_id, organisation_id, request)
    }

    /// Cached entitlement check honoring `cache_ttl_seconds`.
    /// On non-429 4xx HTTP errors (for example 401/403 revoked keys) or local input errors, never
    /// serves cached data and returns the error immediately. On transient availability failures
    /// (network errors, timeouts, HTTP 429 or 5xx), returns a previously cached allow with
    /// `reason == "stale_cache_unavailable"`. Without one it returns the error: an expired denial
    /// says nothing about now. The cache holds at most 10,000 decisions.
    pub fn check_cached(
        &self,
        organisation_id: &str,
        request: &EntitlementCheckRequest,
    ) -> Result<EntitlementCheckResponse> {
        let env_id = require_env(&self.environment_id, "entitlements.check")?;
        let key = format!(
            "{}|{}|{}|{}|{:?}|{:?}",
            env_id,
            organisation_id,
            request.feature.as_deref().unwrap_or(""),
            request.limit_key.as_deref().unwrap_or(""),
            request.current_usage,
            request.write_operation,
        );
        let now = Instant::now();
        let cached = self
            .cache
            .lock()
            .unwrap_or_else(|e| e.into_inner())
            .get(&key)
            .cloned();
        if let Some(entry) = &cached
            && now < entry.expires_at
        {
            return Ok(entry.response.clone());
        }
        match self.check(organisation_id, request) {
            Ok(resp) => {
                if resp.cache_ttl_seconds > 0 {
                    let ttl = Duration::from_secs(resp.cache_ttl_seconds as u64);
                    let entry = EntitlementCacheEntry {
                        response: resp.clone(),
                        expires_at: now + ttl,
                    };
                    self.remember(key, entry, now);
                }
                Ok(resp)
            }
            Err(err) => {
                if !is_transient_entitlement_error(&err) {
                    self.cache
                        .lock()
                        .unwrap_or_else(|e| e.into_inner())
                        .remove(&key);
                    return Err(err);
                }
                if let Some(mut entry) = cached.filter(|entry| entry.response.allowed) {
                    entry.response.reason = "stale_cache_unavailable".to_owned();
                    return Ok(entry.response);
                }
                Err(err)
            }
        }
    }

    /// Makes room by dropping expired decisions, then the one that expires first.
    fn remember(&self, key: String, entry: EntitlementCacheEntry, now: Instant) {
        let mut cache = self.cache.lock().unwrap_or_else(|e| e.into_inner());
        if cache.len() >= MAX_CACHED_ENTITLEMENTS && !cache.contains_key(&key) {
            cache.retain(|_, old| now < old.expires_at);
        }
        if cache.len() >= MAX_CACHED_ENTITLEMENTS && !cache.contains_key(&key) {
            let first = cache.iter().min_by_key(|(_, old)| old.expires_at);
            if let Some(first) = first.map(|(key, _)| key.clone()) {
                cache.remove(&first);
            }
        }
        cache.insert(key, entry);
    }

    /// Cached boolean entitlement check for one feature key using [`Self::check_cached`].
    pub fn may(&self, organisation_id: &str, feature: &str) -> Result<bool> {
        Ok(self
            .check_cached(
                organisation_id,
                &EntitlementCheckRequest {
                    feature: Some(feature.to_owned()),
                    ..EntitlementCheckRequest::default()
                },
            )?
            .allowed)
    }

    pub fn clear_cache(&self) {
        self.cache.lock().unwrap_or_else(|e| e.into_inner()).clear();
    }
}

fn is_transient_entitlement_error(err: &Error) -> bool {
    match err {
        Error::Api(api) => api.status == 429 || api.status >= 500,
        Error::Transport(_) | Error::RateLimited(_) => true,
        Error::Decode(_)
        | Error::InvalidResponse(_)
        | Error::InvalidInput(_)
        | Error::DeviceLogin(_)
        | Error::UnsupportedFakeRoute(_) => false,
    }
}

/// Environment feature flags and org evaluation.
#[derive(Debug, Clone)]
pub struct AppFeatureFlagsClient {
    pub(crate) client: CustdClient,
    pub(crate) environment_id: Option<String>,
}

impl AppFeatureFlagsClient {
    pub fn list(&self) -> Result<FeatureFlagListResponse> {
        let env_id = require_env(&self.environment_id, "feature_flags.list")?;
        self.client.list_environment_feature_flags(env_id)
    }

    pub fn upsert(
        &self,
        flag_key: &str,
        request: &UpsertFeatureFlagRequest,
    ) -> Result<FeatureFlag> {
        let env_id = require_env(&self.environment_id, "feature_flags.upsert")?;
        self.client
            .upsert_environment_feature_flag(env_id, flag_key, request)
    }

    pub fn delete(&self, flag_key: &str) -> Result<()> {
        let env_id = require_env(&self.environment_id, "feature_flags.delete")?;
        self.client
            .delete_environment_feature_flag(env_id, flag_key)
    }

    pub fn list_for_org(&self, organisation_id: &str) -> Result<OrgFeatureFlagsResponse> {
        let env_id = require_env(&self.environment_id, "feature_flags.list_for_org")?;
        self.client
            .list_environment_org_feature_flags(env_id, organisation_id)
    }

    pub fn is_enabled(
        &self,
        organisation_id: &str,
        flag_key: &str,
        default_value: bool,
    ) -> Result<bool> {
        let res = self.list_for_org(organisation_id)?;
        Ok(res
            .flags
            .iter()
            .find(|f| f.flag_key == flag_key)
            .map(|f| f.enabled)
            .unwrap_or(default_value))
    }
}

/// Unified notification centre dispatch, in-app inbox, and recipient preferences.
#[derive(Debug, Clone)]
pub struct AppInboxClient {
    pub(crate) client: CustdClient,
    pub(crate) environment_id: Option<String>,
}

impl AppInboxClient {
    pub fn notify(&self, request: &NotifyRequest) -> Result<NotifyResult> {
        let env_id = require_env(&self.environment_id, "inbox.notify")?;
        self.client.notify_recipient(env_id, request)
    }

    pub fn list(
        &self,
        recipient_subject: &str,
        organisation_id: Option<&str>,
        unread_only: Option<bool>,
        limit: Option<i64>,
    ) -> Result<InboxResponse> {
        let env_id = require_env(&self.environment_id, "inbox.list")?;
        self.client.list_recipient_inbox(
            env_id,
            recipient_subject,
            organisation_id,
            unread_only,
            limit,
        )
    }

    pub fn mark_read(
        &self,
        recipient_subject: &str,
        notification_id: &str,
    ) -> Result<MarkReadResult> {
        let env_id = require_env(&self.environment_id, "inbox.mark_read")?;
        self.client
            .mark_inbox_notification_read(env_id, recipient_subject, notification_id)
    }

    pub fn mark_all_read(
        &self,
        recipient_subject: &str,
        request: &MarkAllReadRequest,
        organisation_id: Option<&str>,
    ) -> Result<MarkAllReadResult> {
        let env_id = require_env(&self.environment_id, "inbox.mark_all_read")?;
        self.client.mark_all_inbox_notifications_read(
            env_id,
            recipient_subject,
            request,
            organisation_id,
        )
    }

    pub fn get_preferences(&self, recipient_subject: &str) -> Result<NotificationPreferences> {
        let env_id = require_env(&self.environment_id, "inbox.get_preferences")?;
        self.client
            .get_notification_preferences(env_id, recipient_subject)
    }

    pub fn update_preferences(
        &self,
        recipient_subject: &str,
        request: &UpdatePreferencesRequest,
    ) -> Result<NotificationPreferences> {
        let env_id = require_env(&self.environment_id, "inbox.update_preferences")?;
        self.client
            .update_notification_preferences(env_id, recipient_subject, request)
    }
}

/// Customer outbound webhooks and delivery replay.
#[derive(Debug, Clone)]
pub struct AppWebhooksClient {
    pub(crate) client: CustdClient,
    pub(crate) environment_id: Option<String>,
}

impl AppWebhooksClient {
    pub fn create(
        &self,
        organisation_id: &str,
        request: &CreateWebhookRequest,
    ) -> Result<CreateWebhookResponse> {
        let env_id = require_env(&self.environment_id, "webhooks.create")?;
        self.client
            .create_customer_webhook(env_id, organisation_id, request)
    }

    pub fn list(&self, organisation_id: &str) -> Result<ListWebhooksResponse> {
        let env_id = require_env(&self.environment_id, "webhooks.list")?;
        self.client.list_customer_webhooks(env_id, organisation_id)
    }

    pub fn update(
        &self,
        organisation_id: &str,
        webhook_id: &str,
        request: &UpdateWebhookRequest,
    ) -> Result<UpdateWebhookResponse> {
        let env_id = require_env(&self.environment_id, "webhooks.update")?;
        self.client
            .update_customer_webhook(env_id, organisation_id, webhook_id, request)
    }

    pub fn delete(&self, organisation_id: &str, webhook_id: &str) -> Result<()> {
        let env_id = require_env(&self.environment_id, "webhooks.delete")?;
        self.client
            .delete_customer_webhook(env_id, organisation_id, webhook_id)
    }

    pub fn emit(
        &self,
        organisation_id: &str,
        request: &EmitWebhookRequest,
    ) -> Result<EmitWebhookResponse> {
        let env_id = require_env(&self.environment_id, "webhooks.emit")?;
        self.client
            .emit_customer_webhook_event(env_id, organisation_id, request)
    }

    pub fn list_deliveries(
        &self,
        organisation_id: &str,
        webhook_id: &str,
        limit: Option<i64>,
    ) -> Result<ListDeliveriesResponse> {
        let env_id = require_env(&self.environment_id, "webhooks.list_deliveries")?;
        self.client
            .list_customer_webhook_deliveries(env_id, organisation_id, webhook_id, limit)
    }

    pub fn replay_delivery(
        &self,
        organisation_id: &str,
        delivery_id: &str,
    ) -> Result<WebhookDelivery> {
        let env_id = require_env(&self.environment_id, "webhooks.replay_delivery")?;
        self.client
            .replay_customer_webhook_delivery(env_id, organisation_id, delivery_id)
    }
}

/// An idempotency key already used in this environment for a job with other details. (409)
pub const DURABLE_JOB_IDEMPOTENCY_CONFLICT_CODE: &str = "durable_job_idempotency_conflict";
/// A retry of a job that does not need attention. (409)
pub const DURABLE_JOB_NOT_RETRYABLE_CODE: &str = "durable_job_not_retryable";
/// A cancel of a job that is running or completed. (409)
pub const DURABLE_JOB_NOT_CANCELLABLE_CODE: &str = "durable_job_not_cancellable";
/// A rotation within 24 hours of the last one, without force or revokePrevious. (409)
pub const SIGNING_SECRET_ROTATION_IN_PROGRESS_CODE: &str = "signing_secret_rotation_in_progress";

/// Durable background jobs.
#[derive(Debug, Clone)]
pub struct AppJobsClient {
    pub(crate) client: CustdClient,
    pub(crate) environment_id: Option<String>,
}

impl AppJobsClient {
    pub fn enqueue(&self, request: &EnqueueJobRequest) -> Result<DurableJob> {
        let env_id = require_env(&self.environment_id, "jobs.enqueue")?;
        self.client.enqueue_durable_job(env_id, request)
    }

    pub fn list(
        &self,
        status: Option<ListDurableJobsStatus>,
        organisation_id: Option<&str>,
        job_key: Option<&str>,
        limit: Option<i64>,
    ) -> Result<ListJobsResponse> {
        let env_id = require_env(&self.environment_id, "jobs.list")?;
        self.client
            .list_durable_jobs(env_id, status, organisation_id, job_key, limit)
    }

    pub fn get(&self, job_id: &str) -> Result<DurableJob> {
        let env_id = require_env(&self.environment_id, "jobs.get")?;
        self.client.get_durable_job(env_id, job_id)
    }

    pub fn cancel(&self, job_id: &str) -> Result<DurableJob> {
        let env_id = require_env(&self.environment_id, "jobs.cancel")?;
        self.client.cancel_durable_job(env_id, job_id)
    }

    pub fn retry(&self, job_id: &str) -> Result<DurableJob> {
        let env_id = require_env(&self.environment_id, "jobs.retry")?;
        self.client.retry_durable_job(env_id, job_id)
    }

    /// The secret that signs `X-Custd-Job-Signature`. Keep it on your server.
    pub fn signing_secret(&self) -> Result<SigningSecretResponse> {
        let env_id = require_env(&self.environment_id, "jobs.signing_secret")?;
        self.client.get_durable_job_signing_secret(env_id)
    }

    /// Replaces the signing secret. The old one keeps signing `X-Custd-Job-Signature-Previous` for
    /// 24 hours, and rotating again in that time is refused (409) unless `force` or
    /// `revoke_previous` is set.
    pub fn rotate_signing_secret(
        &self,
        request: Option<&RotateSigningSecretRequest>,
    ) -> Result<SigningSecretResponse> {
        let env_id = require_env(&self.environment_id, "jobs.rotate_signing_secret")?;
        self.client
            .rotate_durable_job_signing_secret(env_id, request)
    }
}

/// Permission-filtered org-scoped full-text search.
#[derive(Debug, Clone)]
pub struct AppSearchClient {
    pub(crate) client: CustdClient,
    pub(crate) environment_id: Option<String>,
}

impl AppSearchClient {
    pub fn index_documents(
        &self,
        organisation_id: &str,
        request: &IndexSearchDocumentsRequest,
    ) -> Result<IndexSearchDocumentsResponse> {
        let env_id = require_env(&self.environment_id, "search.index_documents")?;
        self.client
            .index_processing_search_documents(env_id, organisation_id, request)
    }

    pub fn delete_document(&self, organisation_id: &str, doc_id: &str) -> Result<()> {
        let env_id = require_env(&self.environment_id, "search.delete_document")?;
        self.client
            .delete_processing_search_document(env_id, organisation_id, doc_id)
    }

    pub fn query(
        &self,
        organisation_id: &str,
        request: &SearchQueryRequest,
    ) -> Result<QueryResult> {
        let env_id = require_env(&self.environment_id, "search.query")?;
        self.client
            .query_processing_search(env_id, organisation_id, request)
    }
}

/// CSV import staging, mapping, patching, commit/undo, and formula-safe export.
#[derive(Debug, Clone)]
pub struct AppImportsClient {
    pub(crate) client: CustdClient,
    pub(crate) environment_id: Option<String>,
}

impl AppImportsClient {
    pub fn create(
        &self,
        organisation_id: &str,
        request: &CreateCSVImportRequest,
    ) -> Result<ImportDetail> {
        let env_id = require_env(&self.environment_id, "imports.create")?;
        self.client
            .create_processing_csv_import(env_id, organisation_id, request)
    }

    pub fn get(
        &self,
        organisation_id: &str,
        import_id: &str,
        limit: Option<i64>,
        offset: Option<i64>,
        only_errors: Option<bool>,
    ) -> Result<ImportDetail> {
        let env_id = require_env(&self.environment_id, "imports.get")?;
        self.client.get_processing_csv_import(
            env_id,
            organisation_id,
            import_id,
            limit,
            offset,
            only_errors,
        )
    }

    pub fn update_mapping(
        &self,
        organisation_id: &str,
        import_id: &str,
        request: &UpdateCSVMappingRequest,
    ) -> Result<ImportSummary> {
        let env_id = require_env(&self.environment_id, "imports.update_mapping")?;
        self.client.update_processing_csv_import_mapping(
            env_id,
            organisation_id,
            import_id,
            request,
        )
    }

    pub fn patch_rows(
        &self,
        organisation_id: &str,
        import_id: &str,
        request: &PatchCSVRowsRequest,
    ) -> Result<ImportSummary> {
        let env_id = require_env(&self.environment_id, "imports.patch_rows")?;
        self.client
            .patch_processing_csv_import_rows(env_id, organisation_id, import_id, request)
    }

    pub fn commit(
        &self,
        organisation_id: &str,
        import_id: &str,
        request: &CommitCSVImportRequest,
    ) -> Result<CommitResult> {
        let env_id = require_env(&self.environment_id, "imports.commit")?;
        self.client
            .commit_processing_csv_import(env_id, organisation_id, import_id, request)
    }

    pub fn undo(&self, organisation_id: &str, import_id: &str) -> Result<UndoResult> {
        let env_id = require_env(&self.environment_id, "imports.undo")?;
        self.client
            .undo_processing_csv_import(env_id, organisation_id, import_id)
    }

    pub fn export_csv(
        &self,
        organisation_id: &str,
        request: &ProcessingCsvExportRequest,
    ) -> Result<ProcessingCsvExportResult> {
        let env_id = require_env(&self.environment_id, "imports.export_csv")?;
        self.client
            .export_processing_csv(env_id, organisation_id, request)
    }
}

/// Versioned HTML-to-PDF templates and rendering.
#[derive(Debug, Clone)]
pub struct AppPdfClient {
    pub(crate) client: CustdClient,
    pub(crate) environment_id: Option<String>,
}

impl AppPdfClient {
    pub fn publish_template(&self, request: &PublishPDFTemplateRequest) -> Result<TemplateRecord> {
        let env_id = require_env(&self.environment_id, "pdf.publish_template")?;
        self.client.publish_processing_pdf_template(env_id, request)
    }

    pub fn list_templates(&self, template_key: Option<&str>) -> Result<ListPDFTemplatesResponse> {
        let env_id = require_env(&self.environment_id, "pdf.list_templates")?;
        self.client
            .list_processing_pdf_templates(env_id, template_key)
    }

    pub fn render(&self, request: &RenderPDFRequest) -> Result<RenderPDFResponse> {
        let env_id = require_env(&self.environment_id, "pdf.render")?;
        self.client.render_processing_pdf(env_id, request)
    }
}

#[cfg(test)]
mod tests {
    use std::sync::atomic::{AtomicUsize, Ordering};
    use std::sync::{Arc, Mutex};
    use std::time::{Duration, Instant};

    use crate::client::CustdClient;
    use crate::transport::{HttpRequest, HttpResponse, HttpStream, Transport, TransportError};
    use crate::{EntitlementCheckRequest, Error};

    struct PhaseTransport {
        phase: Arc<Mutex<&'static str>>,
        fail_status: Option<u16>,
        calls: Arc<AtomicUsize>,
    }

    impl Transport for PhaseTransport {
        fn send(
            &self,
            _request: &HttpRequest,
        ) -> std::result::Result<HttpResponse, TransportError> {
            self.calls.fetch_add(1, Ordering::SeqCst);
            let phase = *self.phase.lock().unwrap_or_else(|e| e.into_inner());
            if phase == "deny" {
                return Ok(HttpResponse {
                    status: 200,
                    headers: vec![("content-type".to_owned(), "application/json".to_owned())],
                    body: br#"{"allowed":false,"reason":"not_in_plan","planKey":"pro","status":"active","cacheTtlSeconds":60}"#.to_vec(),
                });
            }
            if phase == "allow" {
                return Ok(HttpResponse {
                    status: 200,
                    headers: vec![("content-type".to_owned(), "application/json".to_owned())],
                    body: br#"{"allowed":true,"reason":"allowed","planKey":"pro","status":"active","cacheTtlSeconds":60}"#.to_vec(),
                });
            }
            if let Some(status) = self.fail_status {
                return Ok(HttpResponse {
                    status,
                    headers: vec![(
                        "content-type".to_owned(),
                        "application/problem+json".to_owned(),
                    )],
                    body: format!(r#"{{"title":"error","status":{status}}}"#).into_bytes(),
                });
            }
            Err(TransportError::Failed("network down".to_owned()))
        }

        fn stream(
            &self,
            _request: &HttpRequest,
        ) -> std::result::Result<HttpStream, TransportError> {
            Err(TransportError::Failed(
                "stream unused in unit test".to_owned(),
            ))
        }
    }

    fn client_with_transport(transport: PhaseTransport) -> CustdClient {
        let mut client = CustdClient::new("https://api.custd.test", "tok");
        client.transport = Arc::new(transport);
        client
    }

    fn expire_all(entitlements: &super::AppEntitlementsClient) {
        let past = Instant::now() - Duration::from_secs(1);
        for entry in entitlements
            .cache
            .lock()
            .unwrap_or_else(|e| e.into_inner())
            .values_mut()
        {
            entry.expires_at = past;
        }
    }

    #[test]
    fn entitlements_401_and_403_never_serve_cache() {
        for status in [401u16, 403u16] {
            let phase = Arc::new(Mutex::new("allow"));
            let transport = PhaseTransport {
                phase: Arc::clone(&phase),
                fail_status: Some(status),
                calls: Arc::new(AtomicUsize::new(0)),
            };
            let client = client_with_transport(transport);
            let entitlements = client.app().with_environment_id("env-1").entitlements();

            let req = EntitlementCheckRequest {
                feature: Some("sso".to_owned()),
                ..EntitlementCheckRequest::default()
            };
            let first = entitlements
                .check_cached("org-1", &req)
                .expect("warm cache");
            assert!(first.allowed);

            expire_all(&entitlements);
            *phase.lock().unwrap_or_else(|e| e.into_inner()) = "denied";

            let err = entitlements
                .check_cached("org-1", &req)
                .expect_err("must return error on 401/403 even with prior cached allow");
            assert!(matches!(err, Error::Api(ref api) if api.status == status));
            let may_err = entitlements
                .may("org-1", "sso")
                .expect_err("may must fail closed on 401/403");
            assert!(matches!(may_err, Error::Api(ref api) if api.status == status));
        }
    }

    #[test]
    fn entitlements_warm_cache_serves_stale_on_503_and_network_error() {
        for fail_status in [Some(503u16), None] {
            let phase = Arc::new(Mutex::new("allow"));
            let transport = PhaseTransport {
                phase: Arc::clone(&phase),
                fail_status,
                calls: Arc::new(AtomicUsize::new(0)),
            };
            let client = client_with_transport(transport);
            let entitlements = client.app().with_environment_id("env-1").entitlements();

            let req = EntitlementCheckRequest {
                feature: Some("sso".to_owned()),
                ..EntitlementCheckRequest::default()
            };
            let first = entitlements
                .check_cached("org-1", &req)
                .expect("warm cache");
            assert!(first.allowed);

            expire_all(&entitlements);
            *phase.lock().unwrap_or_else(|e| e.into_inner()) = "outage";

            let stale = entitlements
                .check_cached("org-1", &req)
                .expect("warm cache should serve stale_cache_unavailable");
            assert!(stale.allowed);
            assert_eq!(stale.reason, "stale_cache_unavailable");
            assert!(entitlements.may("org-1", "sso").expect("may stale cache"));
        }
    }

    #[test]
    fn entitlements_report_an_outage_instead_of_an_expired_denial_and_stay_bounded() {
        let phase = Arc::new(Mutex::new("deny"));
        let calls = Arc::new(AtomicUsize::new(0));
        let client = client_with_transport(PhaseTransport {
            phase: Arc::clone(&phase),
            fail_status: Some(503),
            calls: Arc::clone(&calls),
        });
        let entitlements = client.app().with_environment_id("env-1").entitlements();
        let check = |usage: i64| {
            let request = EntitlementCheckRequest {
                limit_key: Some("seats".to_owned()),
                current_usage: Some(usage),
                ..EntitlementCheckRequest::default()
            };
            entitlements.check_cached("org-1", &request)
        };

        for usage in 0..=10_000 {
            check(usage).expect("denial");
        }
        assert_eq!(entitlements.cache.lock().unwrap().len(), 10_000);
        calls.store(0, Ordering::SeqCst);
        check(10_000).expect("cached denial");
        assert_eq!(calls.load(Ordering::SeqCst), 0);

        expire_all(&entitlements);
        *phase.lock().unwrap() = "outage";
        let err = check(10_000).expect_err("an expired denial must not be served");
        assert!(matches!(err, Error::Api(ref api) if api.status == 503));
    }

    #[test]
    fn entitlements_cold_cache_fails_closed_on_503_and_network_error() {
        for fail_status in [Some(503u16), None] {
            let phase = Arc::new(Mutex::new("outage"));
            let transport = PhaseTransport {
                phase: Arc::clone(&phase),
                fail_status,
                calls: Arc::new(AtomicUsize::new(0)),
            };
            let client = client_with_transport(transport);
            let entitlements = client.app().with_environment_id("env-1").entitlements();

            let req = EntitlementCheckRequest {
                feature: Some("sso".to_owned()),
                ..EntitlementCheckRequest::default()
            };
            assert!(entitlements.check_cached("org-1", &req).is_err());
            assert!(entitlements.may("org-1", "sso").is_err());
        }
    }
}

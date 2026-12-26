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
    SearchQueryRequest, TemplateRecord, UndoResult, UpdateCSVMappingRequest,
    UpdatePreferencesRequest, UpdateWebhookRequest, UpdateWebhookResponse,
    UpsertFeatureFlagRequest, UpsertOrgPlanRequest, UpsertPlanRequest, VerifyKeyRequest,
    VerifyKeyResponse, WebhookDelivery,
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

    pub fn revoke_invitation(&self, organisation_id: &str, invitation_id: &str) -> Result<()> {
        let env_id = require_env(&self.environment_id, "teams.revoke_invitation")?;
        self.client
            .revoke_environment_org_invitation(env_id, organisation_id, invitation_id)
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

    pub fn remove_member(&self, organisation_id: &str, membership_id: &str) -> Result<()> {
        let env_id = require_env(&self.environment_id, "teams.remove_member")?;
        self.client
            .remove_environment_org_member(env_id, organisation_id, membership_id)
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

    pub fn revoke(&self, organisation_id: &str, key_id: &str) -> Result<()> {
        let env_id = require_env(&self.environment_id, "api_keys.revoke")?;
        self.client
            .revoke_environment_org_api_key(env_id, organisation_id, key_id)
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

#[derive(Debug, Clone)]
pub(crate) struct EntitlementCacheEntry {
    pub(crate) response: EntitlementCheckResponse,
    pub(crate) expires_at: Instant,
}

pub(crate) type EntitlementCache = Arc<Mutex<HashMap<String, EntitlementCacheEntry>>>;

/// Plans, org subscriptions, and cached fail-open entitlement checks.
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

    /// Cached fail-open entitlement check honoring `cache_ttl_seconds`.
    /// When Custd is slow or unreachable, returns stale cached decision or fails open
    /// (`allowed: true, reason: "fail_open_unavailable"`) so paying customers are never locked out.
    pub fn check_cached(
        &self,
        organisation_id: &str,
        request: &EntitlementCheckRequest,
    ) -> EntitlementCheckResponse {
        let key = format!(
            "{}|{}|{}|{}|{:?}|{:?}",
            self.environment_id.as_deref().unwrap_or(""),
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
            return entry.response.clone();
        }
        match self.check(organisation_id, request) {
            Ok(resp) => {
                if resp.cache_ttl_seconds > 0 {
                    let ttl = Duration::from_secs(resp.cache_ttl_seconds as u64);
                    self.cache.lock().unwrap_or_else(|e| e.into_inner()).insert(
                        key,
                        EntitlementCacheEntry {
                            response: resp.clone(),
                            expires_at: now + ttl,
                        },
                    );
                }
                resp
            }
            Err(_) => {
                if let Some(entry) = cached {
                    return entry.response;
                }
                EntitlementCheckResponse {
                    allowed: true,
                    reason: "fail_open_unavailable".to_owned(),
                    plan_key: String::new(),
                    status: "unknown".to_owned(),
                    cache_ttl_seconds: 0,
                    limit: None,
                    remaining: None,
                }
            }
        }
    }

    /// Fail-open cached boolean entitlement check for one feature key.
    pub fn may(&self, organisation_id: &str, feature: &str) -> bool {
        self.check_cached(
            organisation_id,
            &EntitlementCheckRequest {
                feature: Some(feature.to_owned()),
                ..EntitlementCheckRequest::default()
            },
        )
        .allowed
    }

    pub fn clear_cache(&self) {
        self.cache.lock().unwrap_or_else(|e| e.into_inner()).clear();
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

//! Campaign email Release 6 & 7 routes: address checks, tracking settings and metrics,
//! message archives, lead scoring, inbound reply domains, and CRM connectors.

use std::{collections::BTreeMap, fmt};

use serde::{Deserialize, Serialize};

use crate::Result;
use crate::api_path::{NO_BODY, api_path};
use crate::client::CustdClient;
use crate::company_domains::CompanyDomainRecord;
use crate::measurement::null_as_empty;
use crate::transport::{Method, percent_encode};

fn is_false(value: &bool) -> bool {
    !*value
}

// ---------------------------------------------------------------------------
// Email address checks
// ---------------------------------------------------------------------------

/// Explicit verdict of a zero-paid-dependency email address check.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum CampaignEmailAddressCheckStatus {
    Valid,
    Invalid,
    Unknown,
}

/// Reason why a checked email address received its status.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum CampaignEmailAddressCheckReason {
    MxFound,
    ARecordFallback,
    Syntax,
    ReservedDomain,
    NullMx,
    DomainNotFound,
    NoMailRoute,
    UnroutableMx,
    DnsLookupUnavailable,
}

/// Bounded batch of raw email addresses to check.
#[derive(Debug, Clone, PartialEq, Eq, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CampaignEmailAddressCheckRequest {
    pub addresses: Vec<String>,
}

/// Verification outcome for one checked input email address.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CampaignEmailAddressCheckResult {
    pub input: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub normalized_email: Option<String>,
    pub status: CampaignEmailAddressCheckStatus,
    pub reason: CampaignEmailAddressCheckReason,
    pub is_role: bool,
    pub checked_at: String,
}

/// Ordered per-address check results.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CampaignEmailAddressCheckResponse {
    #[serde(default, deserialize_with = "null_as_empty")]
    pub results: Vec<CampaignEmailAddressCheckResult>,
}

// ---------------------------------------------------------------------------
// Tracking settings & metrics
// ---------------------------------------------------------------------------

/// A company's opt-in email tracking and message archive configuration.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CampaignTrackingSettings {
    pub tracking_enabled: bool,
    pub open_tracking_enabled: bool,
    pub click_tracking_enabled: bool,
    pub branded_base_url: String,
    pub archive_enabled: bool,
    pub archive_retention_days: i64,
    pub operator_archive_allowed: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub updated_at: Option<String>,
}

/// Updates a company's email tracking and archive preferences.
#[derive(Debug, Clone, PartialEq, Eq, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CampaignTrackingSettingsRequest {
    pub tracking_enabled: bool,
    pub open_tracking_enabled: bool,
    pub click_tracking_enabled: bool,
    pub branded_base_url: String,
    pub archive_enabled: bool,
    pub archive_retention_days: i64,
}

/// Optional scope filters for [`CustdClient::get_campaign_tracking_metrics`].
#[derive(Debug, Clone, PartialEq, Eq, Default)]
pub struct CampaignTrackingMetricsQuery {
    pub delivery_uuid: Option<String>,
    pub run_id: Option<String>,
    pub journey_id: Option<String>,
}

/// Open and click counts separating human engagement from automated scanners.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CampaignTrackingCounts {
    pub human_opens: i64,
    pub automated_opens: i64,
    pub human_clicks: i64,
    pub automated_clicks: i64,
}

/// Tracking counts broken down by journey step and email version.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CampaignTrackingStepSummary {
    pub step_id: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub email_version: Option<String>,
    pub counts: CampaignTrackingCounts,
}

/// Aggregated open and click counts for a company or filtered scope.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CampaignTrackingSummary {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub delivery_uuid: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub run_id: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub journey_id: Option<String>,
    pub counts: CampaignTrackingCounts,
    #[serde(
        default,
        deserialize_with = "null_as_empty",
        skip_serializing_if = "Vec::is_empty"
    )]
    pub by_step: Vec<CampaignTrackingStepSummary>,
}

// ---------------------------------------------------------------------------
// Message archives
// ---------------------------------------------------------------------------

/// Optional filters for [`CustdClient::list_campaign_message_archives`].
#[derive(Debug, Clone, PartialEq, Eq, Default)]
pub struct CampaignMessageArchiveQuery {
    pub recipient: Option<String>,
    pub delivery_uuid: Option<String>,
}

/// Metadata summary of one archived email message.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CampaignMessageArchiveItem {
    pub delivery_uuid: String,
    pub message_uuid: String,
    pub template_id: String,
    pub recipient_email: String,
    pub from_address: String,
    pub subject: String,
    pub compressed_bytes: i64,
    pub sent_at: String,
    pub expires_at: String,
}

/// List of archived message summaries for a company.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CampaignMessageArchiveList {
    #[serde(default, deserialize_with = "null_as_empty")]
    pub items: Vec<CampaignMessageArchiveItem>,
}

/// Archived email message including decrypted HTML and plain-text bodies.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CampaignMessageArchiveDetail {
    pub delivery_uuid: String,
    pub message_uuid: String,
    pub template_id: String,
    pub recipient_email: String,
    pub from_address: String,
    pub subject: String,
    pub compressed_bytes: i64,
    pub sent_at: String,
    pub expires_at: String,
    pub html: String,
    pub text: String,
}

/// Deletes archived messages for a recipient email and/or delivery UUID.
#[derive(Debug, Clone, PartialEq, Eq, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CampaignMessageArchiveEraseRequest {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub recipient_email: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub delivery_uuid: Option<String>,
}

/// Number of archived messages removed.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CampaignMessageArchiveEraseResponse {
    pub erased_count: i64,
}

// ---------------------------------------------------------------------------
// Lead scoring
// ---------------------------------------------------------------------------

/// Selects whether a lead scoring rule fires on a contact event or a profile field value.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum CampaignLeadScoreTriggerKind {
    Event,
    Field,
}

/// One tenant-configured rule that awards or deducts lead score points.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CampaignLeadScoreRule {
    pub uuid: String,
    pub name: String,
    pub enabled: bool,
    pub trigger_kind: CampaignLeadScoreTriggerKind,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub event_name: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub field_key: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub field_type: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub text_value: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub integer_value: Option<i64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub boolean_value: Option<bool>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub date_value: Option<String>,
    pub points: i64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub max_per_contact: Option<i64>,
    pub created_at: String,
    pub updated_at: String,
}

/// Creates or updates a tenant lead scoring rule.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CampaignLeadScoreRuleRequest {
    pub name: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub enabled: Option<bool>,
    pub trigger_kind: CampaignLeadScoreTriggerKind,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub event_name: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub field_key: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub field_type: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub text_value: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub integer_value: Option<i64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub boolean_value: Option<bool>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub date_value: Option<String>,
    pub points: i64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub max_per_contact: Option<i64>,
}

/// A company's configured lead scoring rules.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CampaignLeadScoreRuleList {
    #[serde(default, deserialize_with = "null_as_empty")]
    pub rules: Vec<CampaignLeadScoreRule>,
}

/// Optional filters for [`CustdClient::list_campaign_lead_scores`].
#[derive(Debug, Clone, PartialEq, Eq, Default)]
pub struct CampaignLeadScoresQuery {
    pub email: Option<String>,
    pub limit: Option<i64>,
}

/// Current materialized lead score for one contact email.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CampaignContactLeadScore {
    pub email: String,
    pub score: i64,
    pub updated_at: String,
}

/// Materialized lead scores for a company.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CampaignContactLeadScoreList {
    #[serde(default, deserialize_with = "null_as_empty")]
    pub scores: Vec<CampaignContactLeadScore>,
}

// ---------------------------------------------------------------------------
// Inbound reply domains & message erasure
// ---------------------------------------------------------------------------

/// One tenant-registered inbound reply domain. A proven company domain verifies it:
/// `company_domain` names the one that covers it, or the one to prove, and while it is unverified
/// `proof_record` is that company domain's one TXT record, which proves it and every name under it.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CampaignInboundEmailDomain {
    pub uuid: String,
    pub domain: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub company_domain: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub proof_record: Option<CompanyDomainRecord>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub verified_at: Option<String>,
    pub emit_contact_event: bool,
    pub deliver_webhook: bool,
    pub retention_days: i64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub revoked_at: Option<String>,
    pub created_at: String,
    pub updated_at: String,
}

/// List of inbound reply domains registered for a company.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CampaignInboundEmailDomainList {
    #[serde(default, deserialize_with = "null_as_empty")]
    pub domains: Vec<CampaignInboundEmailDomain>,
}

/// Registers an inbound reply domain for a company.
#[derive(Debug, Clone, PartialEq, Eq, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CampaignInboundEmailDomainCreateRequest {
    pub domain: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub emit_contact_event: Option<bool>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub deliver_webhook: Option<bool>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub retention_days: Option<i64>,
}

/// Erases stored inbound messages either by message UUID or sender email.
#[derive(Debug, Clone, PartialEq, Eq, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CampaignInboundEmailEraseRequest {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub message_uuid: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub email: Option<String>,
}

/// Number of stored inbound messages deleted.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CampaignInboundEmailEraseResponse {
    pub deleted: i64,
}

// ---------------------------------------------------------------------------
// CRM connectors & sync deliveries
// ---------------------------------------------------------------------------

/// One tenant-configured, revocable generic CRM sync connector.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CampaignCrmConnector {
    pub uuid: String,
    pub name: String,
    pub endpoint_url: String,
    pub auth_header_name: String,
    pub has_credential: bool,
    #[serde(default)]
    pub field_mapping: BTreeMap<String, String>,
    pub enabled: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub revoked_at: Option<String>,
    pub created_at: String,
    pub updated_at: String,
}

/// List of CRM connectors configured for a company.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CampaignCrmConnectorList {
    #[serde(default, deserialize_with = "null_as_empty")]
    pub connectors: Vec<CampaignCrmConnector>,
}

/// Creates or updates a CRM sync connector. `credential` is redacted in `Debug` output.
#[derive(Clone, PartialEq, Eq, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CampaignCrmConnectorRequest {
    pub name: String,
    pub endpoint_url: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub auth_header_name: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub credential: Option<String>,
    #[serde(default, skip_serializing_if = "is_false")]
    pub clear_credential: bool,
    #[serde(default, skip_serializing_if = "BTreeMap::is_empty")]
    pub field_mapping: BTreeMap<String, String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub enabled: Option<bool>,
}

impl fmt::Debug for CampaignCrmConnectorRequest {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.debug_struct("CampaignCrmConnectorRequest")
            .field("name", &self.name)
            .field("endpoint_url", &self.endpoint_url)
            .field("auth_header_name", &self.auth_header_name)
            .field(
                "credential",
                &self.credential.as_ref().map(|_| "<redacted>"),
            )
            .field("clear_credential", &self.clear_credential)
            .field("field_mapping", &self.field_mapping)
            .field("enabled", &self.enabled)
            .finish()
    }
}

/// Queues one idempotent contact sync to a CRM connector.
#[derive(Debug, Clone, PartialEq, Eq, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CampaignCrmSyncRequest {
    pub email: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub idempotency_key: Option<String>,
}

/// Lifecycle state of one CRM sync delivery.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum CampaignCrmSyncDeliveryState {
    Pending,
    Sent,
    Failed,
    Revoked,
}

/// One persisted CRM sync delivery attempt record.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CampaignCrmSyncDelivery {
    pub uuid: String,
    pub connector_id: String,
    pub idempotency_key: String,
    pub email: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub journey_id: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub step_id: Option<String>,
    pub payload_hash: String,
    pub state: CampaignCrmSyncDeliveryState,
    pub attempt_count: i64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub last_status: Option<i64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub last_error_class: Option<String>,
    pub created_at: String,
    pub updated_at: String,
}

/// List of CRM sync deliveries for one connector.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CampaignCrmSyncDeliveryList {
    #[serde(default, deserialize_with = "null_as_empty")]
    pub deliveries: Vec<CampaignCrmSyncDelivery>,
}

// ---------------------------------------------------------------------------
// Path helpers & client methods
// ---------------------------------------------------------------------------

fn tracking_settings_path(company_slug: &str) -> String {
    format!(
        "/api/v1/campaign-email/tracking-settings/{}",
        percent_encode(company_slug)
    )
}

fn archives_path(company_slug: &str) -> String {
    format!(
        "/api/v1/campaign-email/archives/{}",
        percent_encode(company_slug)
    )
}

fn lead_scoring_rules_path(company_slug: &str) -> String {
    format!(
        "/api/v1/campaign-email/lead-scoring/rules/{}",
        percent_encode(company_slug)
    )
}

fn inbound_domains_path(company_slug: &str) -> String {
    format!(
        "/api/v1/campaign-email/inbound-domains/{}",
        percent_encode(company_slug)
    )
}

fn crm_connectors_path(company_slug: &str) -> String {
    format!(
        "/api/v1/campaign-email/crm-connectors/{}",
        percent_encode(company_slug)
    )
}

impl CustdClient {
    /// Check a bounded batch of email addresses for syntax and DNS mail-route validity.
    pub fn check_campaign_email_addresses(
        &self,
        company_slug: &str,
        request: &CampaignEmailAddressCheckRequest,
    ) -> Result<CampaignEmailAddressCheckResponse> {
        let path = format!(
            "/api/v1/campaign-email/address-checks/{}",
            percent_encode(company_slug)
        );
        self.call(Method::Post, &path, Some(request))
    }

    /// Read a company's opt-in email tracking and message archive settings.
    pub fn get_campaign_tracking_settings(
        &self,
        company_slug: &str,
    ) -> Result<CampaignTrackingSettings> {
        self.call(Method::Get, &tracking_settings_path(company_slug), NO_BODY)
    }

    /// Update a company's email tracking and message archive settings.
    pub fn update_campaign_tracking_settings(
        &self,
        company_slug: &str,
        request: &CampaignTrackingSettingsRequest,
    ) -> Result<CampaignTrackingSettings> {
        self.call(
            Method::Put,
            &tracking_settings_path(company_slug),
            Some(request),
        )
    }

    /// Read aggregated human and automated open/click metrics for a company or scope.
    pub fn get_campaign_tracking_metrics(
        &self,
        company_slug: &str,
        query: &CampaignTrackingMetricsQuery,
    ) -> Result<CampaignTrackingSummary> {
        let path = api_path(
            format!(
                "/api/v1/campaign-email/tracking-metrics/{}",
                percent_encode(company_slug)
            ),
            &[
                ("deliveryUuid", query.delivery_uuid.clone()),
                ("runId", query.run_id.clone()),
                ("journeyId", query.journey_id.clone()),
            ],
            None,
        );
        self.call(Method::Get, &path, NO_BODY)
    }

    /// List archived email message metadata summaries for a company.
    pub fn list_campaign_message_archives(
        &self,
        company_slug: &str,
        query: &CampaignMessageArchiveQuery,
    ) -> Result<CampaignMessageArchiveList> {
        let path = api_path(
            archives_path(company_slug),
            &[
                ("recipient", query.recipient.clone()),
                ("deliveryUuid", query.delivery_uuid.clone()),
            ],
            None,
        );
        self.call(Method::Get, &path, NO_BODY)
    }

    /// Read one archived email message including its decrypted HTML and text bodies.
    pub fn get_campaign_message_archive(
        &self,
        company_slug: &str,
        delivery_uuid: &str,
    ) -> Result<CampaignMessageArchiveDetail> {
        let path = format!(
            "{}/{}",
            archives_path(company_slug),
            percent_encode(delivery_uuid)
        );
        self.call(Method::Get, &path, NO_BODY)
    }

    /// Erase archived email messages for a recipient email and/or delivery UUID.
    pub fn erase_campaign_message_archives(
        &self,
        company_slug: &str,
        request: &CampaignMessageArchiveEraseRequest,
    ) -> Result<CampaignMessageArchiveEraseResponse> {
        let path = format!("{}/erase", archives_path(company_slug));
        self.call(Method::Post, &path, Some(request))
    }

    /// List a company's configured lead scoring rules.
    pub fn list_campaign_lead_score_rules(
        &self,
        company_slug: &str,
    ) -> Result<CampaignLeadScoreRuleList> {
        self.call(Method::Get, &lead_scoring_rules_path(company_slug), NO_BODY)
    }

    /// Create a lead scoring rule for a company.
    pub fn create_campaign_lead_score_rule(
        &self,
        company_slug: &str,
        request: &CampaignLeadScoreRuleRequest,
    ) -> Result<CampaignLeadScoreRule> {
        self.call(
            Method::Post,
            &lead_scoring_rules_path(company_slug),
            Some(request),
        )
    }

    /// Update an existing lead scoring rule for a company.
    pub fn update_campaign_lead_score_rule(
        &self,
        company_slug: &str,
        rule_id: &str,
        request: &CampaignLeadScoreRuleRequest,
    ) -> Result<CampaignLeadScoreRule> {
        let path = format!(
            "{}/{}",
            lead_scoring_rules_path(company_slug),
            percent_encode(rule_id)
        );
        self.call(Method::Put, &path, Some(request))
    }

    /// Delete a lead scoring rule for a company.
    pub fn delete_campaign_lead_score_rule(&self, company_slug: &str, rule_id: &str) -> Result<()> {
        let path = format!(
            "{}/{}",
            lead_scoring_rules_path(company_slug),
            percent_encode(rule_id)
        );
        self.call(Method::Delete, &path, NO_BODY)
    }

    /// List materialized contact lead scores for a company.
    pub fn list_campaign_lead_scores(
        &self,
        company_slug: &str,
        query: &CampaignLeadScoresQuery,
    ) -> Result<CampaignContactLeadScoreList> {
        let path = api_path(
            format!(
                "/api/v1/campaign-email/lead-scoring/scores/{}",
                percent_encode(company_slug)
            ),
            &[
                ("email", query.email.clone()),
                ("limit", query.limit.map(|n| n.to_string())),
            ],
            None,
        );
        self.call(Method::Get, &path, NO_BODY)
    }

    /// List inbound reply domains registered for a company.
    pub fn list_campaign_inbound_email_domains(
        &self,
        company_slug: &str,
    ) -> Result<CampaignInboundEmailDomainList> {
        self.call(Method::Get, &inbound_domains_path(company_slug), NO_BODY)
    }

    /// Register a new inbound reply domain for a company.
    pub fn create_campaign_inbound_email_domain(
        &self,
        company_slug: &str,
        request: &CampaignInboundEmailDomainCreateRequest,
    ) -> Result<CampaignInboundEmailDomain> {
        self.call(
            Method::Post,
            &inbound_domains_path(company_slug),
            Some(request),
        )
    }

    /// Verify a company's inbound reply domain once a proven company domain covers it. Until then
    /// it returns the domain unverified (`verified_at` is `None`) with the company domain's
    /// `proof_record` to publish; that is not an error. A verified domain is never checked again.
    pub fn verify_campaign_inbound_email_domain(
        &self,
        company_slug: &str,
        domain_id: &str,
    ) -> Result<CampaignInboundEmailDomain> {
        let path = format!(
            "{}/{}/verify",
            inbound_domains_path(company_slug),
            percent_encode(domain_id)
        );
        self.call(Method::Post, &path, NO_BODY)
    }

    /// Revoke an inbound reply domain for a company.
    pub fn revoke_campaign_inbound_email_domain(
        &self,
        company_slug: &str,
        domain_id: &str,
    ) -> Result<()> {
        let path = format!(
            "{}/{}",
            inbound_domains_path(company_slug),
            percent_encode(domain_id)
        );
        self.call(Method::Delete, &path, NO_BODY)
    }

    /// Erase stored inbound email messages by message UUID or sender email.
    pub fn erase_campaign_inbound_email_messages(
        &self,
        company_slug: &str,
        request: &CampaignInboundEmailEraseRequest,
    ) -> Result<CampaignInboundEmailEraseResponse> {
        let path = format!(
            "/api/v1/campaign-email/inbound-messages/{}/erase",
            percent_encode(company_slug)
        );
        self.call(Method::Post, &path, Some(request))
    }

    /// List generic CRM sync connectors configured for a company.
    pub fn list_campaign_crm_connectors(
        &self,
        company_slug: &str,
    ) -> Result<CampaignCrmConnectorList> {
        self.call(Method::Get, &crm_connectors_path(company_slug), NO_BODY)
    }

    /// Create a generic CRM sync connector for a company.
    pub fn create_campaign_crm_connector(
        &self,
        company_slug: &str,
        request: &CampaignCrmConnectorRequest,
    ) -> Result<CampaignCrmConnector> {
        self.call(
            Method::Post,
            &crm_connectors_path(company_slug),
            Some(request),
        )
    }

    /// Update an existing generic CRM sync connector for a company.
    pub fn update_campaign_crm_connector(
        &self,
        company_slug: &str,
        connector_id: &str,
        request: &CampaignCrmConnectorRequest,
    ) -> Result<CampaignCrmConnector> {
        let path = format!(
            "{}/{}",
            crm_connectors_path(company_slug),
            percent_encode(connector_id)
        );
        self.call(Method::Put, &path, Some(request))
    }

    /// Revoke a generic CRM sync connector and cancel pending deliveries.
    pub fn revoke_campaign_crm_connector(
        &self,
        company_slug: &str,
        connector_id: &str,
    ) -> Result<CampaignCrmConnector> {
        let path = format!(
            "{}/{}/revoke",
            crm_connectors_path(company_slug),
            percent_encode(connector_id)
        );
        self.call(Method::Post, &path, NO_BODY)
    }

    /// Queue an idempotent contact sync to a CRM connector.
    pub fn queue_campaign_crm_sync(
        &self,
        company_slug: &str,
        connector_id: &str,
        request: &CampaignCrmSyncRequest,
    ) -> Result<CampaignCrmSyncDelivery> {
        let path = format!(
            "{}/{}/sync",
            crm_connectors_path(company_slug),
            percent_encode(connector_id)
        );
        self.call(Method::Post, &path, Some(request))
    }

    /// List persisted sync delivery records for a CRM connector.
    pub fn list_campaign_crm_sync_deliveries(
        &self,
        company_slug: &str,
        connector_id: &str,
        limit: Option<i64>,
    ) -> Result<CampaignCrmSyncDeliveryList> {
        let path = api_path(
            format!(
                "{}/{}/deliveries",
                crm_connectors_path(company_slug),
                percent_encode(connector_id)
            ),
            &[("limit", limit.map(|n| n.to_string()))],
            None,
        );
        self.call(Method::Get, &path, NO_BODY)
    }
}

//! The archive's merge model: coverage, the person and conversation lookups, and the keyed observations, names and
//! aliases that importers and the WhatsApp connector record. The connector calls these with its
//! scoped bearer and passes its bound `source_generation` on every write.
use serde::{Deserialize, Serialize};

use crate::api_path::{NO_BODY, api_path};
use crate::app_messages::{AppMessageConnectorStatus, AppMessageSource, ROOT};
use crate::client::CustdClient;
use crate::measurement::null_as_empty;
use crate::transport::Method;
use crate::{Error, Result};

const MAX_LOOKUP_LIMIT: i64 = 50;

/// What the archive holds, what is missing and what is still recovering. `status` and
/// `reasons` are the headline; the rest drills down, with `chats` the per-chat detail.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppMessageCoverageReport {
    /// complete, partial, stale or unavailable.
    pub status: String,
    /// Why the status is not complete; empty when complete.
    #[serde(deserialize_with = "null_as_empty")]
    pub reasons: Vec<String>,
    pub generated_at: String,
    pub summary: AppMessageCoverageSummary,
    #[serde(deserialize_with = "null_as_empty")]
    pub sources: Vec<AppMessageSourceCoverage>,
    pub attachments: AppMessageAttachmentCoverage,
    #[serde(deserialize_with = "null_as_empty")]
    pub conflicts: Vec<AppMessageConflictCoverage>,
    pub connector: AppMessageConnectorStatus,
    #[serde(deserialize_with = "null_as_empty")]
    pub chats: Vec<AppMessageChatCoverage>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppMessageCoverageSummary {
    pub chats: i64,
    pub chats_behind_best_source: i64,
    pub messages: i64,
    pub unplaced_messages: i64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub oldest_message_at: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub newest_message_at: Option<String>,
    pub open_conflicts: i64,
}

/// What one observation source (native, wacli, export or apple_reader) saw.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppMessageSourceCoverage {
    pub source: String,
    pub messages: i64,
    pub observations: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppMessageAttachmentCoverage {
    pub stored: i64,
    pub uploading: i64,
    pub extraction: AppMessageAttachmentExtraction,
    pub thumbnails: AppMessageThumbnailCoverage,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppMessageAttachmentExtraction {
    pub pending: i64,
    pub ready: i64,
    pub partial: i64,
    pub failed: i64,
    pub skipped: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppMessageThumbnailCoverage {
    pub not_requested: i64,
    pub pending: i64,
    pub ready: i64,
    pub failed: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppMessageConflictCoverage {
    pub kind: String,
    pub open: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppMessageChatCoverage {
    pub chat_uuid: String,
    pub source: String,
    pub kind: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub name: Option<String>,
    pub messages: i64,
    pub oldest_message_at: String,
    pub newest_message_at: String,
    pub attachments_stored: i64,
    pub open_conflicts: i64,
    pub sources: AppMessageChatSources,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppMessageChatSources {
    pub primary_source: String,
    pub best_source: String,
    pub behind_best_source: i64,
    #[serde(deserialize_with = "null_as_empty")]
    pub observed: Vec<AppMessageSourceCoverage>,
}

/// Lists the owner's people for the person filter. A query keeps people whose name contains
/// it, ignoring case; `limit` is 1 to 50 (default 20).
#[derive(Debug, Clone, Default)]
pub struct AppMessagePeopleRequest {
    pub query: Option<String>,
    pub limit: Option<i64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppMessagePerson {
    pub person_uuid: String,
    pub display_name: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppMessagePeopleResponse {
    /// Names starting with the query first, then by name.
    #[serde(deserialize_with = "null_as_empty")]
    pub people: Vec<AppMessagePerson>,
}

/// Lists the owner's conversations for the conversation filter. A query keeps conversations whose
/// name contains it, ignoring case; `limit` is 1 to 50 (default 20).
#[derive(Debug, Clone, Default)]
pub struct AppMessageChatsRequest {
    pub query: Option<String>,
    pub limit: Option<i64>,
}

/// Whether a conversation is with one person or a group.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum AppMessageChatKind {
    Direct,
    Group,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppMessageChat {
    pub conversation_uuid: String,
    pub display_name: String,
    pub kind: AppMessageChatKind,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppMessageChatsResponse {
    /// Names starting with the query first, then the most recently active.
    #[serde(deserialize_with = "null_as_empty")]
    pub chats: Vec<AppMessageChat>,
}

/// Sightings of messages from one source. A WhatsApp batch names the source generation it was
/// captured under; the connector and native records must.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppMessageObservationBatch {
    pub source: AppMessageSource,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub source_generation: Option<i64>,
    pub observations: Vec<AppMessageObservation>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppMessageObservation {
    /// native, wacli, export or apple_reader.
    pub observation_source: String,
    pub record_key: String,
    /// Earlier record key of the same capture, for re-keying.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub previous_record_key: Option<String>,
    pub chat_address: String,
    /// Required for incoming messages.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub author_address: Option<String>,
    /// incoming or outgoing.
    pub direction: String,
    /// Absent for export lines.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub provider_message_id: Option<String>,
    pub timestamp: String,
    pub text: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppMessageObservationResult {
    pub record_key: String,
    /// created, merged, already_observed, conflict, suppressed or invalid.
    pub outcome: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub message_uuid: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub error_code: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppMessageObservationBatchResponse {
    #[serde(deserialize_with = "null_as_empty")]
    pub results: Vec<AppMessageObservationResult>,
}

/// Names seen on one source for correspondents and group chats.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppMessageContactBatch {
    pub source: AppMessageSource,
    /// WhatsApp only; required from the connector.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub source_generation: Option<i64>,
    pub contacts: Vec<AppMessageContact>,
    pub chat_names: Vec<AppMessageChatName>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppMessageContact {
    pub address: String,
    /// address_book, saved_contact, business or push.
    pub name_kind: String,
    pub name: String,
    pub observed_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppMessageChatName {
    pub chat_address: String,
    pub name: String,
    pub observed_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppMessageContactBatchResponse {
    pub recorded_names: i64,
    pub linked_people: i64,
}

/// The owner's contact cards, up to 500. Each card becomes one person who owns its phones and
/// emails across every source.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppMessageAddressBookRequest {
    pub cards: Vec<AppMessageAddressBookCard>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppMessageAddressBookCard {
    pub display_name: String,
    /// International format: + and digits, for example +27821234567.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub phones: Vec<String>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub emails: Vec<String>,
}

/// A card touching a person the owner confirmed is counted in `conflicts` and changes nothing.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppMessageAddressBookResponse {
    pub created: i64,
    pub updated: i64,
    pub merged: i64,
    pub conflicts: i64,
    pub linked_senders: i64,
}

/// Most address pairs one alias write accepts.
pub const APP_MESSAGE_MAX_ALIAS_BATCH_ITEMS: usize = 500;

/// `AppMessageAliasResult::status` values.
pub const APP_MESSAGE_ALIAS_LINKED: &str = "linked";
pub const APP_MESSAGE_ALIAS_INVALID: &str = "invalid";

/// Pairs of addresses on one source account that name the same correspondent or chat, such
/// as a phone address and its WhatsApp linked ID.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppMessageAliasBatch {
    pub source: AppMessageSource,
    /// WhatsApp only; required from the connector.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub source_generation: Option<i64>,
    pub aliases: Vec<AppMessageAlias>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppMessageAlias {
    pub address: String,
    pub alias: String,
}

/// One result per pair, in request order.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppMessageAliasBatchResponse {
    #[serde(deserialize_with = "null_as_empty")]
    pub results: Vec<AppMessageAliasResult>,
}

/// A pair is linked or invalid; an invalid pair changed nothing and did not block the others.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppMessageAliasResult {
    pub address: String,
    pub alias: String,
    pub status: String,
    pub merged_messages: i64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub error_code: Option<String>,
}

impl CustdClient {
    /// Read the archive's coverage, as the signed-in owner or with the owner's connector bearer.
    pub fn app_message_coverage(&self) -> Result<AppMessageCoverageReport> {
        self.call(Method::Get, &format!("{ROOT}/coverage"), NO_BODY)
    }

    /// List the owner's people for the search person filter.
    pub fn app_message_people(
        &self,
        request: &AppMessagePeopleRequest,
    ) -> Result<AppMessagePeopleResponse> {
        let path = lookup_path("people", request.query.clone(), request.limit)?;
        self.call(Method::Get, &path, NO_BODY)
    }

    /// List the owner's conversations for the search conversation filter.
    pub fn app_message_chats(
        &self,
        request: &AppMessageChatsRequest,
    ) -> Result<AppMessageChatsResponse> {
        let path = lookup_path("chats", request.query.clone(), request.limit)?;
        self.call(Method::Get, &path, NO_BODY)
    }

    /// Record keyed message sightings from one source.
    pub fn observe_app_messages(
        &self,
        request: &AppMessageObservationBatch,
    ) -> Result<AppMessageObservationBatchResponse> {
        self.call(Method::Post, &format!("{ROOT}/observations"), Some(request))
    }

    /// Record correspondent and group names seen on one source.
    pub fn record_app_message_contacts(
        &self,
        request: &AppMessageContactBatch,
    ) -> Result<AppMessageContactBatchResponse> {
        self.call(Method::Post, &format!("{ROOT}/contacts"), Some(request))
    }

    /// Import the owner's contact cards as people across every source.
    pub fn import_app_message_address_book(
        &self,
        request: &AppMessageAddressBookRequest,
    ) -> Result<AppMessageAddressBookResponse> {
        self.call(
            Method::Post,
            &format!("{ROOT}/people/address-book"),
            Some(request),
        )
    }

    /// Record that each pair of addresses names the same correspondent or chat.
    pub fn link_app_message_aliases(
        &self,
        request: &AppMessageAliasBatch,
    ) -> Result<AppMessageAliasBatchResponse> {
        self.call(Method::Post, &format!("{ROOT}/aliases"), Some(request))
    }
}

/// Builds a name lookup path; an omitted limit takes the server default.
fn lookup_path(lookup: &str, query: Option<String>, limit: Option<i64>) -> Result<String> {
    if limit.is_some_and(|limit| !(1..=MAX_LOOKUP_LIMIT).contains(&limit)) {
        return Err(Error::InvalidInput(format!(
            "archive {lookup} limit must be 1 to {MAX_LOOKUP_LIMIT}"
        )));
    }
    Ok(api_path(
        format!("{ROOT}/{lookup}"),
        &[
            ("query", query),
            ("limit", limit.map(|limit| limit.to_string())),
        ],
        None,
    ))
}

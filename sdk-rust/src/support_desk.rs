//! Custd Support Desk SDK (client-server, staff/desk, environment server credentials, and Custd
//! sign-in token actor helper).

use std::collections::HashMap;
use std::fmt;

use base64::Engine as _;
use base64::engine::general_purpose::URL_SAFE_NO_PAD;
use serde::de::DeserializeOwned;
use serde::{Deserialize, Serialize};
use serde_json::Value;

use crate::api_path::{NO_BODY, api_path};
use crate::client::{CustdClient, IDEMPOTENCY_KEY};
use crate::error::{Error, Problem};
use crate::measurement::null_as_empty;
use crate::transport::{HttpResponse, Method, percent_encode};

pub const SUPPORT_CODE_NOT_ENABLED: &str = "support_not_enabled";
pub const SUPPORT_CODE_NOT_FOUND: &str = "not_found";
pub const SUPPORT_CODE_TICKET_CLOSED: &str = "ticket_closed";
pub const SUPPORT_CODE_TICKET_CHANGED: &str = "ticket_changed";
pub const SUPPORT_CODE_TOO_MANY_OPEN_TICKETS: &str = "too_many_open_tickets";
pub const SUPPORT_CODE_TOO_MANY_MESSAGES: &str = "too_many_messages";
pub const SUPPORT_CODE_KEY_REUSED: &str = "key_reused";
pub const SUPPORT_CODE_FILE_TYPE_REFUSED: &str = "file_type_refused";
pub const SUPPORT_CODE_FILE_TOO_LARGE: &str = "file_too_large";
pub const SUPPORT_CODE_UNAVAILABLE: &str = "unavailable";

/// Typed error returned by Support Desk SDK operations.
#[derive(Debug, Clone)]
pub struct SupportError {
    pub status: Option<u16>,
    pub code: String,
    pub detail: String,
    pub trace_id: Option<String>,
    pub retry_after_seconds: Option<u64>,
    pub problem: Option<Box<Problem>>,
    pub current_last_sequence: Option<i64>,
    pub newer_messages: Vec<SupportStaffMessage>,
}

impl SupportError {
    /// True when support-api could not be reached or answered 5xx / `unavailable`.
    pub fn is_unavailable(&self) -> bool {
        self.status.is_none_or(|s| s >= 500) || self.code == SUPPORT_CODE_UNAVAILABLE
    }
}

impl fmt::Display for SupportError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "custd support: {} [code={}]", self.detail, self.code)
    }
}

impl std::error::Error for SupportError {}

pub type SupportResult<T> = std::result::Result<T, Box<SupportError>>;

// --- Client-server Support DTOs ---

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SupportAccount {
    pub id: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub name: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SupportActorUser {
    pub id: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub name: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub email: Option<String>,
    #[serde(default)]
    pub email_verified: bool,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SupportActor {
    pub account: SupportAccount,
    pub user: SupportActorUser,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SupportTicketLink {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub link_uuid: Option<String>,
    pub kind: String,
    pub id: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub label: Option<String>,
    #[serde(default, skip_serializing_if = "String::is_empty")]
    pub url: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub console_path: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub app_environment_uuid: Option<String>,
    #[serde(default)]
    pub staff_only: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub created_at: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct OpenSupportTicketRequest {
    pub account: SupportAccount,
    pub user: SupportActorUser,
    pub subject: String,
    pub text: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub mailbox_uuid: Option<String>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub links: Vec<SupportTicketLink>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub attachment_uuids: Vec<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct OpenSupportTicketResponse {
    pub ticket_uuid: String,
    pub number: i64,
    pub status_slug: String,
    pub subject: String,
    pub opened_at: String,
    pub last_sequence: i64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub message_uuid: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SupportRequester {
    pub requester_uuid: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub user_id: Option<String>,
    pub name: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub email: Option<String>,
    #[serde(default)]
    pub email_verified: bool,
    pub created_at: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SupportPublicTicketSummary {
    pub ticket_uuid: String,
    pub number: i64,
    pub status_slug: String,
    pub subject: String,
    pub account_id: String,
    pub opened_at: String,
    pub last_message_at: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub resolved_at: Option<String>,
    pub last_sequence: i64,
    pub unread_count: i64,
}

#[derive(Debug, Clone, Default)]
pub struct ListSupportTicketsOptions {
    pub account_id: String,
    pub user_id: Option<String>,
    pub status: Option<String>,
    pub limit: Option<i64>,
    pub cursor: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ListSupportTicketsResponse {
    #[serde(default, deserialize_with = "null_as_empty")]
    pub items: Vec<SupportPublicTicketSummary>,
    pub total_count: i64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub next_cursor: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SupportPublicTicketDetail {
    pub ticket: SupportPublicTicketSummary,
    #[serde(default, deserialize_with = "null_as_empty")]
    pub participants: Vec<SupportRequester>,
    #[serde(default, deserialize_with = "null_as_empty")]
    pub links: Vec<SupportTicketLink>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SupportPublicMessage {
    pub message_uuid: String,
    pub ticket_uuid: String,
    pub sequence: i64,
    pub author_kind: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub author_external_id: Option<String>,
    pub author_name: String,
    pub source_slug: String,
    pub text: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub attachments: Option<Vec<SupportAttachment>>,
    pub created_at: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ListSupportMessagesResponse {
    #[serde(default, deserialize_with = "null_as_empty")]
    pub items: Vec<SupportPublicMessage>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AddSupportMessageRequest {
    pub account_id: String,
    pub user: SupportActorUser,
    pub text: String,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub attachment_uuids: Vec<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ResolveSupportTicketRequest {
    pub account_id: String,
    pub user: SupportActorUser,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MarkSupportTicketReadRequest {
    pub account_id: String,
    pub user_id: String,
    pub last_read_sequence: i64,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SupportAttachment {
    pub attachment_uuid: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub ticket_uuid: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub message_uuid: Option<String>,
    pub filename: String,
    pub content_type: String,
    pub size_bytes: i64,
    pub created_at: String,
}

#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreateSupportDownloadLinkInput {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub account_id: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub disposition: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub ttl_seconds: Option<i64>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SupportDownloadLink {
    pub url: String,
    pub expires_at: String,
    pub attachment_uuid: String,
    pub filename: String,
    pub content_type: String,
    pub size_bytes: i64,
    pub disposition: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SupportErasureSummary {
    pub desk_uuid: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub environment_uuid: Option<String>,
    pub account_uuid: String,
    pub erased_tickets: i64,
    pub deleted_files: i64,
    pub deleted_inbound_messages: i64,
    pub invalidated_exports: i64,
}

// --- Staff / Desk Support DTOs ---

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SupportDesk {
    pub desk_uuid: String,
    pub name: String,
    pub enabled: bool,
    pub retention_days: i64,
    pub auto_resolve_days: i64,
    pub auto_close_days: i64,
    #[serde(default)]
    pub reminder_hours: Option<i64>,
    #[serde(default)]
    pub held_count: i64,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ListSupportDesksResponse {
    #[serde(default, deserialize_with = "null_as_empty")]
    pub items: Vec<SupportDesk>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreateSupportDeskRequest {
    pub name: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub enabled: Option<bool>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub retention_days: Option<i64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub auto_resolve_days: Option<i64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub auto_close_days: Option<i64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub reminder_hours: Option<i64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub default_mailbox_name: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub default_sender_name: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SupportMailboxSource {
    pub source_uuid: String,
    pub mailbox_uuid: String,
    pub source_slug: String,
    pub state: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub intake_address: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub last_item_received_at: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub last_error: Option<String>,
    #[serde(default)]
    pub test_verified: bool,
    #[serde(default)]
    pub held_count: i64,
    pub created_at: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub updated_at: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SupportMailbox {
    pub mailbox_uuid: String,
    pub desk_uuid: String,
    pub name: String,
    pub sender_name: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub reply_domain: Option<String>,
    pub staff_notice_mode: String,
    pub is_default: bool,
    #[serde(default, deserialize_with = "null_as_empty")]
    pub sources: Vec<SupportMailboxSource>,
    #[serde(default)]
    pub held_count: i64,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreateSupportDeskResponse {
    pub desk: SupportDesk,
    pub default_mailbox: SupportMailbox,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SupportEnvironmentNoticeStaff {
    pub environment_uuid: String,
    #[serde(default, deserialize_with = "null_as_empty")]
    pub staff_user_uuids: Vec<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SupportDeskSettings {
    pub desk: SupportDesk,
    #[serde(default, deserialize_with = "null_as_empty")]
    pub environment_notice_staff: Vec<SupportEnvironmentNoticeStaff>,
}

#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateSupportDeskSettingsInput {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub name: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub enabled: Option<bool>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub retention_days: Option<i64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub auto_resolve_days: Option<i64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub auto_close_days: Option<i64>,
    #[serde(default)]
    pub clear_reminder_hours: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub reminder_hours: Option<i64>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub environment_notice_staff: Vec<SupportEnvironmentNoticeStaff>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SupportDeskStatus {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub oldest_waiting_email_at: Option<String>,
    pub failed_delivery_count: i64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub last_inbound_reply_at: Option<String>,
}

/// One person who can get ticket emails and whether they do.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SupportTicketEmailStaffMember {
    pub user_uuid: String,
    pub name: String,
    pub email: String,
    pub enabled: bool,
}

/// Everyone in the company who can get ticket emails.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SupportTicketEmailStaff {
    #[serde(default, deserialize_with = "null_as_empty")]
    pub items: Vec<SupportTicketEmailStaffMember>,
    pub everyone_turned_off: bool,
}

#[derive(Debug, Serialize)]
struct SetTicketEmailStaffRequest {
    enabled: bool,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ListSupportMailboxesResponse {
    #[serde(default, deserialize_with = "null_as_empty")]
    pub items: Vec<SupportMailbox>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreateSupportMailboxRequest {
    pub name: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub sender_name: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub reply_domain: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub staff_notice_mode: Option<String>,
}

#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateSupportMailboxRequest {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub name: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub sender_name: Option<String>,
    #[serde(default)]
    pub clear_reply_domain: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub reply_domain: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub staff_notice_mode: Option<String>,
}

#[derive(Debug, Clone, Default)]
pub struct ListSupportQueueOptions {
    pub view: Option<String>,
    pub status: Option<String>,
    pub desk_uuid: Option<String>,
    pub environment_uuid: Option<String>,
    pub mailbox_uuid: Option<String>,
    pub source: Option<String>,
    pub query: Option<String>,
    pub error_uuid: Option<String>,
    pub limit: Option<i64>,
    pub cursor: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SupportDeskEnvironment {
    pub desk_uuid: String,
    pub environment_uuid: String,
    pub app_name: String,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ListSupportDeskEnvironmentsResponse {
    #[serde(default, deserialize_with = "null_as_empty")]
    pub items: Vec<SupportDeskEnvironment>,
}

#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ConnectSupportDeskEnvironmentRequest {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub app_name: Option<String>,
}

#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AddSupportMailboxSourceRequest {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub source_slug: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SendSupportSourceTestRequest {
    pub forward_email: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SupportSourceTestResponse {
    pub message_id: String,
    pub sent_at: String,
    pub sent_to: String,
    pub source_uuid: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct OpenHeldSupportMailResponse {
    pub opened_count: i64,
    #[serde(default, deserialize_with = "null_as_empty")]
    pub tickets: Vec<SupportStaffTicket>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreateSupportTicketLinkRequest {
    pub kind: String,
    pub target_uuid: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MoveSupportTicketMailboxRequest {
    pub mailbox_uuid: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LinkSupportTicketAccountRequest {
    pub account_id: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub account_name: Option<String>,
    pub environment_uuid: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SupportRequesterSummary {
    pub requester: SupportRequester,
    pub ticket_count: i64,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ListSupportRequestersResponse {
    #[serde(default, deserialize_with = "null_as_empty")]
    pub items: Vec<SupportRequesterSummary>,
}

/// Raw bytes downloaded from a signed Support Desk attachment URL.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct SupportDownloadedAttachment {
    pub content_type: String,
    pub content_disposition: Option<String>,
    pub bytes: Vec<u8>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SupportStaffTicket {
    pub ticket_uuid: String,
    pub desk_uuid: String,
    pub number: i64,
    pub mailbox_uuid: String,
    pub source_slug: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub environment_uuid: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub app_name: Option<String>,
    pub status_slug: String,
    pub is_internal: bool,
    #[serde(default)]
    pub sender_unverified: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub account_uuid: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub account_id: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub account_name: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub requester_uuid: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub requester_name: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub requester_email: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub assignee_user_uuid: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub assignee_name: Option<String>,
    pub opened_at: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub first_staff_reply_at: Option<String>,
    pub last_message_at: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub resolved_at: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub closed_at: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub waiting_since: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub reminded_at: Option<String>,
    pub last_sequence: i64,
    pub subject: String,
    #[serde(default)]
    pub has_failed_delivery: bool,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SupportStaffQueueItem {
    pub ticket: SupportStaffTicket,
    pub desk_name: String,
    pub mailbox_name: String,
    pub unread_count: i64,
    #[serde(default)]
    pub has_failed_delivery: bool,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ListSupportQueueResponse {
    #[serde(default, deserialize_with = "null_as_empty")]
    pub items: Vec<SupportStaffQueueItem>,
    pub total_count: i64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub next_cursor: Option<String>,
    #[serde(default)]
    pub held_count: i64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub held_source_uuid: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub held_desk_uuid: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct OpenSupportStaffTicketRequest {
    #[serde(default)]
    pub is_internal: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub environment_uuid: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub mailbox_uuid: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub account: Option<SupportAccount>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub user: Option<SupportActorUser>,
    pub subject: String,
    pub text: String,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub links: Vec<SupportTicketLink>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub attachment_uuids: Vec<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SupportStaffMessage {
    pub message_uuid: String,
    pub ticket_uuid: String,
    pub sequence: i64,
    pub kind_slug: String,
    pub author_kind: String,
    pub author_name: String,
    pub source_slug: String,
    pub text: String,
    #[serde(default)]
    pub assistant_drafted: bool,
    pub created_at: String,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SupportStaffTicketEvent {
    pub event_uuid: String,
    pub event_type: String,
    pub actor_kind: String,
    pub actor_id: String,
    pub actor_name: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub details: Option<Value>,
    pub created_at: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SupportStaffDraft {
    pub draft_uuid: String,
    pub kind_slug: String,
    pub text: String,
    pub written_by: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SupportActiveWriter {
    pub staff_user_uuid: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub author_name: Option<String>,
    pub kind_slug: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SupportDelivery {
    pub delivery_uuid: String,
    pub ticket_uuid: String,
    pub message_uuid: String,
    pub recipient_email: String,
    pub state_slug: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub reason: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub sent_at: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub failed_at: Option<String>,
    pub created_at: String,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SupportStaffTicketDetail {
    pub ticket: SupportStaffTicket,
    #[serde(default, deserialize_with = "null_as_empty")]
    pub participants: Vec<SupportRequester>,
    #[serde(default, deserialize_with = "null_as_empty")]
    pub messages: Vec<SupportStaffMessage>,
    #[serde(default, deserialize_with = "null_as_empty")]
    pub events: Vec<SupportStaffTicketEvent>,
    #[serde(default, deserialize_with = "null_as_empty")]
    pub links: Vec<SupportTicketLink>,
    #[serde(default, deserialize_with = "null_as_empty")]
    pub drafts: Vec<SupportStaffDraft>,
    #[serde(default, deserialize_with = "null_as_empty")]
    pub active_writers: Vec<SupportActiveWriter>,
    #[serde(default, deserialize_with = "null_as_empty")]
    pub deliveries: Vec<SupportDelivery>,
    #[serde(default, deserialize_with = "null_as_empty")]
    pub attachments: Vec<SupportAttachment>,
    pub unread_count: i64,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ReplySupportStaffTicketRequest {
    pub text: String,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub attachment_uuids: Vec<String>,
    #[serde(default)]
    pub assistant_drafted: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub expected_last_sequence: Option<i64>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AddSupportStaffNoteRequest {
    pub text: String,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub attachment_uuids: Vec<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AssignSupportTicketRequest {
    pub assignee_user_uuid: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub assignee_name: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SaveSupportDraftRequest {
    pub kind_slug: String,
    pub text: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub written_by: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SupportExportCounts {
    pub tickets: i64,
    pub messages: i64,
    pub events: i64,
    pub requesters: i64,
    pub accounts: i64,
    pub files: i64,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SupportExportManifest {
    pub format_version: String,
    pub exported_at: String,
    pub scope: String,
    pub desk_uuid: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub account_uuid: Option<String>,
    pub counts: SupportExportCounts,
    #[serde(default)]
    pub checksums: HashMap<String, String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SupportExport {
    pub export_uuid: String,
    pub desk_uuid: String,
    pub status: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub manifest: Option<SupportExportManifest>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub error: Option<String>,
    pub created_at: String,
    pub expires_at: String,
}

// --- Environment Server Credentials DTOs (P0d) ---

#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreateEnvironmentServerCredentialRequest {
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub services: Vec<String>,
    #[serde(default)]
    pub allow_support_erase: bool,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateEnvironmentServerCredentialRequest {
    pub services: Vec<String>,
    #[serde(default)]
    pub allow_support_erase: bool,
}

/// A new or replaced server credential; `client_secret` is in this response only.
#[derive(Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EnvironmentServerCredential {
    pub client_id: String,
    pub client_secret: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub app: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub environment_id: Option<String>,
    pub scope: String,
    #[serde(default, deserialize_with = "null_as_empty")]
    pub scopes: Vec<String>,
    #[serde(default, deserialize_with = "null_as_empty")]
    pub services: Vec<String>,
}

impl fmt::Debug for EnvironmentServerCredential {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.debug_struct("EnvironmentServerCredential")
            .field("client_id", &self.client_id)
            .field("client_secret", &"<redacted>")
            .field("app", &self.app)
            .field("environment_id", &self.environment_id)
            .field("scope", &self.scope)
            .field("scopes", &self.scopes)
            .field("services", &self.services)
            .finish()
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EnvironmentServerCredentialSummary {
    pub client_id: String,
    pub created_at: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub app: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub environment_id: Option<String>,
    #[serde(default, deserialize_with = "null_as_empty")]
    pub scopes: Vec<String>,
    #[serde(default, deserialize_with = "null_as_empty")]
    pub services: Vec<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EnvironmentServerCredentialList {
    #[serde(default, deserialize_with = "null_as_empty")]
    pub credentials: Vec<EnvironmentServerCredentialSummary>,
}

// --- Sign-in Token Helper ---

/// Decodes a verified Custd sign-in JWT into a Support account and acting user, refusing any
/// token whose environment claim is missing or does not match `expected_environment_uuid`.
pub fn support_actor_from_sign_in_token(
    token: &str,
    expected_environment_uuid: &str,
) -> crate::Result<SupportActor> {
    let expected_env = expected_environment_uuid.trim();
    if expected_env.is_empty() {
        return Err(Error::InvalidInput(
            "custd support: expected_environment_uuid is required".to_owned(),
        ));
    }
    let claims = decode_jwt_payload(token)?;
    let token_env = first_str_claim(&claims, &["env_id", "environment_id", "environmentId"])
        .ok_or_else(|| {
            Error::InvalidInput(
                "custd support: sign-in token is missing environment claim".to_owned(),
            )
        })?;
    if !token_env.eq_ignore_ascii_case(expected_env) {
        return Err(Error::InvalidInput(format!(
            "custd support: sign-in token environment {token_env:?} does not match expected {expected_env:?}"
        )));
    }
    let account_id = first_str_claim(
        &claims,
        &[
            "org_id",
            "organisation_id",
            "organization_id",
            "orgId",
            "organisationId",
        ],
    )
    .ok_or_else(|| {
        Error::InvalidInput(
            "custd support: sign-in token is missing organisation/account claim".to_owned(),
        )
    })?;
    let user_id = first_str_claim(&claims, &["user_id", "sub", "userId"]).ok_or_else(|| {
        Error::InvalidInput("custd support: sign-in token is missing user claim".to_owned())
    })?;

    Ok(SupportActor {
        account: SupportAccount {
            id: account_id,
            name: first_str_claim(
                &claims,
                &[
                    "org_name",
                    "organisation_name",
                    "organization_name",
                    "orgName",
                    "organisationName",
                ],
            ),
        },
        user: SupportActorUser {
            id: user_id,
            name: first_str_claim(&claims, &["name", "display_name", "preferred_username"]),
            email: first_str_claim(&claims, &["email"]),
            email_verified: first_bool_claim(&claims, &["email_verified", "emailVerified"]),
        },
    })
}

fn decode_jwt_payload(raw: &str) -> crate::Result<serde_json::Map<String, Value>> {
    let mut trimmed = raw.trim();
    if trimmed.len() > 7 && trimmed[..7].eq_ignore_ascii_case("bearer ") {
        trimmed = trimmed[7..].trim();
    }
    let parts: Vec<&str> = trimmed.split('.').collect();
    if parts.len() != 3 || parts.iter().any(|p| p.is_empty()) {
        return Err(Error::InvalidInput(
            "custd support: sign-in token must be a compact JWT".to_owned(),
        ));
    }
    let unpadded = parts[1].trim_end_matches('=');
    let payload_bytes = URL_SAFE_NO_PAD
        .decode(unpadded)
        .map_err(|e| Error::InvalidInput(format!("custd support: invalid JWT payload: {e}")))?;
    let val: Value = serde_json::from_slice(&payload_bytes)
        .map_err(|e| Error::InvalidInput(format!("custd support: invalid JWT JSON: {e}")))?;
    match val {
        Value::Object(map) => Ok(map),
        _ => Err(Error::InvalidInput(
            "custd support: sign-in token payload must be a JSON object".to_owned(),
        )),
    }
}

fn first_str_claim(claims: &serde_json::Map<String, Value>, keys: &[&str]) -> Option<String> {
    for key in keys {
        if let Some(Value::String(s)) = claims.get(*key) {
            let trimmed = s.trim();
            if !trimmed.is_empty() {
                return Some(trimmed.to_owned());
            }
        }
    }
    None
}

fn first_bool_claim(claims: &serde_json::Map<String, Value>, keys: &[&str]) -> bool {
    for key in keys {
        if let Some(Value::Bool(b)) = claims.get(*key) {
            return *b;
        }
    }
    false
}

// --- Client-server SupportEnvironmentClient ---

/// Client-server Support Desk client keyed to one project environment UUID and bearer token.
#[derive(Clone, Debug)]
pub struct SupportEnvironmentClient {
    client: CustdClient,
    environment_uuid: String,
}

impl SupportEnvironmentClient {
    pub fn new(
        base_url: impl Into<String>,
        bearer_token: impl Into<String>,
        environment_uuid: impl Into<String>,
    ) -> Self {
        Self {
            client: CustdClient::new(base_url, bearer_token),
            environment_uuid: environment_uuid.into().trim().to_owned(),
        }
    }

    pub fn from_client(client: CustdClient, environment_uuid: impl Into<String>) -> Self {
        Self {
            client,
            environment_uuid: environment_uuid.into().trim().to_owned(),
        }
    }

    fn env_path(&self, suffix: &str) -> SupportResult<String> {
        if self.environment_uuid.is_empty() {
            return Err(invalid_support_input("environmentUuid is required"));
        }
        Ok(format!(
            "/api/v1/support/environments/{}{suffix}",
            percent_encode(&self.environment_uuid)
        ))
    }

    pub fn open_ticket(
        &self,
        request: &OpenSupportTicketRequest,
        idempotency_key: &str,
    ) -> SupportResult<OpenSupportTicketResponse> {
        let path = self.env_path("/tickets")?;
        support_json(
            &self.client,
            Method::Post,
            &path,
            Some(request),
            Some(idempotency_key),
        )
    }

    pub fn list_tickets(
        &self,
        options: &ListSupportTicketsOptions,
    ) -> SupportResult<ListSupportTicketsResponse> {
        if options.account_id.trim().is_empty() {
            return Err(invalid_support_input("accountId is required"));
        }
        let base = self.env_path("/tickets")?;
        let path = api_path(
            base,
            &[
                ("accountId", Some(options.account_id.trim().to_owned())),
                ("userId", options.user_id.clone()),
                ("status", options.status.clone()),
                ("limit", options.limit.map(|v| v.to_string())),
                ("cursor", options.cursor.clone()),
            ],
            None,
        );
        support_json(&self.client, Method::Get, &path, NO_BODY, None)
    }

    pub fn get_ticket(
        &self,
        ticket_uuid: &str,
        account_id: &str,
        user_id: Option<&str>,
    ) -> SupportResult<SupportPublicTicketDetail> {
        let tid = require_non_empty(ticket_uuid, "ticketUuid")?;
        let acc = require_non_empty(account_id, "accountId")?;
        let base = self.env_path(&format!("/tickets/{}", percent_encode(tid)))?;
        let path = api_path(
            base,
            &[
                ("accountId", Some(acc.to_owned())),
                ("userId", user_id.map(str::to_owned)),
            ],
            None,
        );
        support_json(&self.client, Method::Get, &path, NO_BODY, None)
    }

    pub fn list_messages(
        &self,
        ticket_uuid: &str,
        account_id: &str,
        user_id: Option<&str>,
    ) -> SupportResult<ListSupportMessagesResponse> {
        let tid = require_non_empty(ticket_uuid, "ticketUuid")?;
        let acc = require_non_empty(account_id, "accountId")?;
        let base = self.env_path(&format!("/tickets/{}/messages", percent_encode(tid)))?;
        let path = api_path(
            base,
            &[
                ("accountId", Some(acc.to_owned())),
                ("userId", user_id.map(str::to_owned)),
            ],
            None,
        );
        support_json(&self.client, Method::Get, &path, NO_BODY, None)
    }

    pub fn add_message(
        &self,
        ticket_uuid: &str,
        request: &AddSupportMessageRequest,
        idempotency_key: &str,
    ) -> SupportResult<SupportPublicMessage> {
        let tid = require_non_empty(ticket_uuid, "ticketUuid")?;
        let path = self.env_path(&format!("/tickets/{}/messages", percent_encode(tid)))?;
        support_json(
            &self.client,
            Method::Post,
            &path,
            Some(request),
            Some(idempotency_key),
        )
    }

    pub fn resolve_ticket(
        &self,
        ticket_uuid: &str,
        request: &ResolveSupportTicketRequest,
    ) -> SupportResult<SupportPublicTicketSummary> {
        let tid = require_non_empty(ticket_uuid, "ticketUuid")?;
        let path = self.env_path(&format!("/tickets/{}/resolve", percent_encode(tid)))?;
        support_json(&self.client, Method::Post, &path, Some(request), None)
    }

    pub fn mark_read(
        &self,
        ticket_uuid: &str,
        request: &MarkSupportTicketReadRequest,
    ) -> SupportResult<()> {
        let tid = require_non_empty(ticket_uuid, "ticketUuid")?;
        let path = self.env_path(&format!("/tickets/{}/read", percent_encode(tid)))?;
        support_void(&self.client, Method::Put, &path, Some(request), None)
    }

    pub fn upload_attachment(
        &self,
        account_id: &str,
        filename: &str,
        data: &[u8],
    ) -> SupportResult<SupportAttachment> {
        let acc = require_non_empty(account_id, "accountId")?;
        let name = require_non_empty(filename, "filename")?.replace(['"', '\r', '\n'], "_");
        let path = self.env_path("/attachments")?;
        let boundary = "custd-support-boundary-7a9b3c";
        let mut payload = Vec::new();
        payload.extend_from_slice(
            format!(
                "--{boundary}\r\nContent-Disposition: form-data; name=\"accountId\"\r\n\r\n{acc}\r\n--{boundary}\r\nContent-Disposition: form-data; name=\"file\"; filename=\"{name}\"\r\nContent-Type: application/octet-stream\r\n\r\n"
            )
            .as_bytes(),
        );
        payload.extend_from_slice(data);
        payload.extend_from_slice(format!("\r\n--{boundary}--\r\n").as_bytes());
        let content_type = format!("multipart/form-data; boundary={boundary}");
        let resp = support_exchange(
            &self.client,
            Method::Post,
            &path,
            &[],
            Some((&content_type, payload)),
        )?;
        decode_support_json(&resp.body)
    }

    pub fn create_attachment_link(
        &self,
        attachment_uuid: &str,
        request: &CreateSupportDownloadLinkInput,
    ) -> SupportResult<SupportDownloadLink> {
        let aid = require_non_empty(attachment_uuid, "attachmentUuid")?;
        let path = self.env_path(&format!("/attachments/{}/link", percent_encode(aid)))?;
        support_json(&self.client, Method::Post, &path, Some(request), None)
    }

    pub fn export_account(&self, account_id: &str) -> SupportResult<Vec<u8>> {
        let acc = require_non_empty(account_id, "accountId")?;
        let path = self.env_path(&format!("/accounts/{}/export", percent_encode(acc)))?;
        let resp = support_exchange(
            &self.client,
            Method::Get,
            &path,
            &[("Accept", "application/zip")],
            None,
        )?;
        Ok(resp.body)
    }

    pub fn erase_account(&self, account_id: &str) -> SupportResult<SupportErasureSummary> {
        let acc = require_non_empty(account_id, "accountId")?;
        let path = self.env_path(&format!("/accounts/{}", percent_encode(acc)))?;
        support_json(&self.client, Method::Delete, &path, NO_BODY, None)
    }

    pub fn anonymise_requester(&self, requester_id: &str) -> SupportResult<SupportRequester> {
        let rid = require_non_empty(requester_id, "requesterId")?;
        let path = self.env_path(&format!("/requesters/{}/anonymise", percent_encode(rid)))?;
        support_json(&self.client, Method::Post, &path, NO_BODY, None)
    }
}

// --- Staff / Desk & Environment Server Credentials methods on CustdClient ---

impl CustdClient {
    /// Returns a client-server Support Desk client scoped to one project environment UUID.
    pub fn support_environment(
        &self,
        environment_uuid: impl Into<String>,
    ) -> SupportEnvironmentClient {
        SupportEnvironmentClient::from_client(self.clone(), environment_uuid)
    }

    pub fn list_support_desks(&self) -> SupportResult<ListSupportDesksResponse> {
        support_json(self, Method::Get, "/api/v1/support/desks", NO_BODY, None)
    }

    pub fn create_support_desk(
        &self,
        request: &CreateSupportDeskRequest,
    ) -> SupportResult<CreateSupportDeskResponse> {
        support_json(
            self,
            Method::Post,
            "/api/v1/support/desks",
            Some(request),
            None,
        )
    }

    pub fn list_support_queue(
        &self,
        options: &ListSupportQueueOptions,
    ) -> SupportResult<ListSupportQueueResponse> {
        let path = api_path(
            "/api/v1/support/queue".to_owned(),
            &[
                ("view", options.view.clone()),
                ("status", options.status.clone()),
                ("deskUuid", options.desk_uuid.clone()),
                ("environmentUuid", options.environment_uuid.clone()),
                ("mailboxUuid", options.mailbox_uuid.clone()),
                ("source", options.source.clone()),
                ("q", options.query.clone()),
                ("errorUuid", options.error_uuid.clone()),
                ("limit", options.limit.map(|v| v.to_string())),
                ("cursor", options.cursor.clone()),
            ],
            None,
        );
        support_json(self, Method::Get, &path, NO_BODY, None)
    }

    pub fn get_support_desk_settings(&self, desk_uuid: &str) -> SupportResult<SupportDeskSettings> {
        let base = desk_path(desk_uuid)?;
        support_json(
            self,
            Method::Get,
            &format!("{base}/settings"),
            NO_BODY,
            None,
        )
    }

    pub fn update_support_desk_settings(
        &self,
        desk_uuid: &str,
        request: &UpdateSupportDeskSettingsInput,
    ) -> SupportResult<SupportDeskSettings> {
        let base = desk_path(desk_uuid)?;
        support_json(
            self,
            Method::Put,
            &format!("{base}/settings"),
            Some(request),
            None,
        )
    }

    pub fn get_support_desk_status(&self, desk_uuid: &str) -> SupportResult<SupportDeskStatus> {
        let base = desk_path(desk_uuid)?;
        support_json(self, Method::Get, &format!("{base}/status"), NO_BODY, None)
    }

    /// Lists who can get emails about new and unassigned tickets, and whether each person does.
    pub fn list_support_ticket_email_staff(&self) -> SupportResult<SupportTicketEmailStaff> {
        support_json(
            self,
            Method::Get,
            "/api/v1/support/ticket-emails/staff",
            NO_BODY,
            None,
        )
    }

    /// Turns emails about new and unassigned tickets on or off for one person.
    pub fn set_support_ticket_email_staff(
        &self,
        user_uuid: &str,
        enabled: bool,
    ) -> SupportResult<SupportTicketEmailStaff> {
        let user = percent_encode(require_non_empty(user_uuid, "userUuid")?);
        support_json(
            self,
            Method::Put,
            &format!("/api/v1/support/ticket-emails/staff/{user}"),
            Some(&SetTicketEmailStaffRequest { enabled }),
            None,
        )
    }

    pub fn list_support_mailboxes(
        &self,
        desk_uuid: &str,
    ) -> SupportResult<ListSupportMailboxesResponse> {
        let base = desk_path(desk_uuid)?;
        support_json(
            self,
            Method::Get,
            &format!("{base}/mailboxes"),
            NO_BODY,
            None,
        )
    }

    pub fn create_support_mailbox(
        &self,
        desk_uuid: &str,
        request: &CreateSupportMailboxRequest,
    ) -> SupportResult<SupportMailbox> {
        let base = desk_path(desk_uuid)?;
        support_json(
            self,
            Method::Post,
            &format!("{base}/mailboxes"),
            Some(request),
            None,
        )
    }

    pub fn update_support_mailbox(
        &self,
        desk_uuid: &str,
        mailbox_uuid: &str,
        request: &UpdateSupportMailboxRequest,
    ) -> SupportResult<SupportMailbox> {
        let base = desk_path(desk_uuid)?;
        let mid = require_non_empty(mailbox_uuid, "mailboxUuid")?;
        support_json(
            self,
            Method::Patch,
            &format!("{base}/mailboxes/{}", percent_encode(mid)),
            Some(request),
            None,
        )
    }

    pub fn open_support_staff_ticket(
        &self,
        desk_uuid: &str,
        request: &OpenSupportStaffTicketRequest,
        idempotency_key: &str,
    ) -> SupportResult<OpenSupportTicketResponse> {
        let base = desk_path(desk_uuid)?;
        support_json(
            self,
            Method::Post,
            &format!("{base}/staff/tickets"),
            Some(request),
            Some(idempotency_key),
        )
    }

    pub fn get_support_staff_ticket(
        &self,
        desk_uuid: &str,
        ticket_uuid: &str,
    ) -> SupportResult<SupportStaffTicketDetail> {
        let base = desk_path(desk_uuid)?;
        let tid = require_non_empty(ticket_uuid, "ticketUuid")?;
        support_json(
            self,
            Method::Get,
            &format!("{base}/staff/tickets/{}", percent_encode(tid)),
            NO_BODY,
            None,
        )
    }

    pub fn reply_support_staff_ticket(
        &self,
        desk_uuid: &str,
        ticket_uuid: &str,
        request: &ReplySupportStaffTicketRequest,
        idempotency_key: &str,
    ) -> SupportResult<SupportStaffMessage> {
        let base = desk_path(desk_uuid)?;
        let tid = require_non_empty(ticket_uuid, "ticketUuid")?;
        support_json(
            self,
            Method::Post,
            &format!("{base}/staff/tickets/{}/replies", percent_encode(tid)),
            Some(request),
            Some(idempotency_key),
        )
    }

    pub fn add_support_staff_note(
        &self,
        desk_uuid: &str,
        ticket_uuid: &str,
        request: &AddSupportStaffNoteRequest,
        idempotency_key: &str,
    ) -> SupportResult<SupportStaffMessage> {
        let base = desk_path(desk_uuid)?;
        let tid = require_non_empty(ticket_uuid, "ticketUuid")?;
        support_json(
            self,
            Method::Post,
            &format!("{base}/staff/tickets/{}/notes", percent_encode(tid)),
            Some(request),
            Some(idempotency_key),
        )
    }

    pub fn assign_support_ticket(
        &self,
        desk_uuid: &str,
        ticket_uuid: &str,
        request: &AssignSupportTicketRequest,
    ) -> SupportResult<SupportStaffTicket> {
        let base = desk_path(desk_uuid)?;
        let tid = require_non_empty(ticket_uuid, "ticketUuid")?;
        support_json(
            self,
            Method::Put,
            &format!("{base}/staff/tickets/{}/assignee", percent_encode(tid)),
            Some(request),
            None,
        )
    }

    pub fn resolve_support_staff_ticket(
        &self,
        desk_uuid: &str,
        ticket_uuid: &str,
    ) -> SupportResult<SupportStaffTicket> {
        let base = desk_path(desk_uuid)?;
        let tid = require_non_empty(ticket_uuid, "ticketUuid")?;
        support_json(
            self,
            Method::Post,
            &format!("{base}/staff/tickets/{}/resolve", percent_encode(tid)),
            NO_BODY,
            None,
        )
    }

    pub fn save_support_draft(
        &self,
        desk_uuid: &str,
        ticket_uuid: &str,
        request: &SaveSupportDraftRequest,
    ) -> SupportResult<SupportStaffDraft> {
        let base = desk_path(desk_uuid)?;
        let tid = require_non_empty(ticket_uuid, "ticketUuid")?;
        support_json(
            self,
            Method::Put,
            &format!("{base}/staff/tickets/{}/draft", percent_encode(tid)),
            Some(request),
            None,
        )
    }

    pub fn delete_support_draft(
        &self,
        desk_uuid: &str,
        ticket_uuid: &str,
        kind: Option<&str>,
    ) -> SupportResult<()> {
        let base = desk_path(desk_uuid)?;
        let tid = require_non_empty(ticket_uuid, "ticketUuid")?;
        let path = api_path(
            format!("{base}/staff/tickets/{}/draft", percent_encode(tid)),
            &[("kind", kind.map(str::to_owned))],
            None,
        );
        support_void(self, Method::Delete, &path, NO_BODY, None)
    }

    pub fn retry_support_delivery(
        &self,
        desk_uuid: &str,
        delivery_uuid: &str,
    ) -> SupportResult<SupportDelivery> {
        let base = desk_path(desk_uuid)?;
        let did = require_non_empty(delivery_uuid, "deliveryUuid")?;
        support_json(
            self,
            Method::Post,
            &format!("{base}/staff/deliveries/{}/retry", percent_encode(did)),
            NO_BODY,
            None,
        )
    }

    pub fn create_support_export(&self, desk_uuid: &str) -> SupportResult<SupportExport> {
        let base = desk_path(desk_uuid)?;
        support_json(
            self,
            Method::Post,
            &format!("{base}/exports"),
            NO_BODY,
            None,
        )
    }

    pub fn get_support_export(
        &self,
        desk_uuid: &str,
        export_uuid: &str,
    ) -> SupportResult<SupportExport> {
        let base = desk_path(desk_uuid)?;
        let eid = require_non_empty(export_uuid, "exportUuid")?;
        support_json(
            self,
            Method::Get,
            &format!("{base}/exports/{}", percent_encode(eid)),
            NO_BODY,
            None,
        )
    }

    /// Download a ready Support Desk export archive as raw ZIP bytes.
    pub fn download_support_export(
        &self,
        desk_uuid: &str,
        export_uuid: &str,
    ) -> SupportResult<Vec<u8>> {
        let base = desk_path(desk_uuid)?;
        let eid = require_non_empty(export_uuid, "exportUuid")?;
        let path = format!("{base}/exports/{}?download=true", percent_encode(eid));
        let resp = support_exchange(
            self,
            Method::Get,
            &path,
            &[("Accept", "application/zip")],
            None,
        )?;
        Ok(resp.body)
    }

    pub fn list_support_desk_environments(
        &self,
        desk_uuid: &str,
    ) -> SupportResult<ListSupportDeskEnvironmentsResponse> {
        let base = desk_path(desk_uuid)?;
        support_json(
            self,
            Method::Get,
            &format!("{base}/environments"),
            NO_BODY,
            None,
        )
    }

    pub fn connect_support_desk_environment(
        &self,
        desk_uuid: &str,
        environment_uuid: &str,
        request: &ConnectSupportDeskEnvironmentRequest,
    ) -> SupportResult<SupportDeskEnvironment> {
        let base = desk_path(desk_uuid)?;
        let eid = require_non_empty(environment_uuid, "environmentUuid")?;
        support_json(
            self,
            Method::Put,
            &format!("{base}/environments/{}", percent_encode(eid)),
            Some(request),
            None,
        )
    }

    pub fn disconnect_support_desk_environment(
        &self,
        desk_uuid: &str,
        environment_uuid: &str,
    ) -> SupportResult<()> {
        let base = desk_path(desk_uuid)?;
        let eid = require_non_empty(environment_uuid, "environmentUuid")?;
        support_void(
            self,
            Method::Delete,
            &format!("{base}/environments/{}", percent_encode(eid)),
            NO_BODY,
            None,
        )
    }

    pub fn add_support_mailbox_source(
        &self,
        desk_uuid: &str,
        mailbox_uuid: &str,
        request: &AddSupportMailboxSourceRequest,
    ) -> SupportResult<SupportMailboxSource> {
        let base = desk_path(desk_uuid)?;
        let mid = require_non_empty(mailbox_uuid, "mailboxUuid")?;
        support_json(
            self,
            Method::Post,
            &format!("{base}/mailboxes/{}/sources", percent_encode(mid)),
            Some(request),
            None,
        )
    }

    pub fn delete_support_mailbox_source(
        &self,
        desk_uuid: &str,
        source_uuid: &str,
    ) -> SupportResult<()> {
        let base = desk_path(desk_uuid)?;
        let sid = require_non_empty(source_uuid, "sourceUuid")?;
        support_void(
            self,
            Method::Delete,
            &format!("{base}/sources/{}", percent_encode(sid)),
            NO_BODY,
            None,
        )
    }

    pub fn test_support_mailbox_source(
        &self,
        desk_uuid: &str,
        source_uuid: &str,
        request: &SendSupportSourceTestRequest,
    ) -> SupportResult<SupportSourceTestResponse> {
        let base = desk_path(desk_uuid)?;
        let sid = require_non_empty(source_uuid, "sourceUuid")?;
        support_json(
            self,
            Method::Post,
            &format!("{base}/sources/{}/test", percent_encode(sid)),
            Some(request),
            None,
        )
    }

    pub fn open_held_support_mailbox_mail(
        &self,
        desk_uuid: &str,
        source_uuid: &str,
    ) -> SupportResult<OpenHeldSupportMailResponse> {
        let base = desk_path(desk_uuid)?;
        let sid = require_non_empty(source_uuid, "sourceUuid")?;
        support_json(
            self,
            Method::Post,
            &format!("{base}/sources/{}/open-held", percent_encode(sid)),
            NO_BODY,
            None,
        )
    }

    pub fn add_support_ticket_link(
        &self,
        desk_uuid: &str,
        ticket_uuid: &str,
        request: &CreateSupportTicketLinkRequest,
    ) -> SupportResult<SupportTicketLink> {
        let base = desk_path(desk_uuid)?;
        let tid = require_non_empty(ticket_uuid, "ticketUuid")?;
        support_json(
            self,
            Method::Post,
            &format!("{base}/staff/tickets/{}/links", percent_encode(tid)),
            Some(request),
            None,
        )
    }

    pub fn delete_support_ticket_link(
        &self,
        desk_uuid: &str,
        ticket_uuid: &str,
        link_uuid: &str,
    ) -> SupportResult<()> {
        let base = desk_path(desk_uuid)?;
        let tid = require_non_empty(ticket_uuid, "ticketUuid")?;
        let lid = require_non_empty(link_uuid, "linkUuid")?;
        support_void(
            self,
            Method::Delete,
            &format!(
                "{base}/staff/tickets/{}/links/{}",
                percent_encode(tid),
                percent_encode(lid)
            ),
            NO_BODY,
            None,
        )
    }

    pub fn move_support_ticket_mailbox(
        &self,
        desk_uuid: &str,
        ticket_uuid: &str,
        request: &MoveSupportTicketMailboxRequest,
    ) -> SupportResult<SupportStaffTicket> {
        let base = desk_path(desk_uuid)?;
        let tid = require_non_empty(ticket_uuid, "ticketUuid")?;
        support_json(
            self,
            Method::Put,
            &format!("{base}/staff/tickets/{}/mailbox", percent_encode(tid)),
            Some(request),
            None,
        )
    }

    pub fn link_support_ticket_account(
        &self,
        desk_uuid: &str,
        ticket_uuid: &str,
        request: &LinkSupportTicketAccountRequest,
    ) -> SupportResult<SupportStaffTicket> {
        let base = desk_path(desk_uuid)?;
        let tid = require_non_empty(ticket_uuid, "ticketUuid")?;
        support_json(
            self,
            Method::Put,
            &format!("{base}/staff/tickets/{}/account", percent_encode(tid)),
            Some(request),
            None,
        )
    }

    pub fn upload_support_staff_attachment(
        &self,
        desk_uuid: &str,
        filename: &str,
        data: &[u8],
    ) -> SupportResult<SupportAttachment> {
        let base = desk_path(desk_uuid)?;
        let name = require_non_empty(filename, "filename")?.replace(['"', '\r', '\n'], "_");
        let path = format!("{base}/staff/attachments");
        let boundary = "custd-support-boundary-7a9b3c";
        let mut payload = Vec::new();
        payload.extend_from_slice(
            format!(
                "--{boundary}\r\nContent-Disposition: form-data; name=\"file\"; filename=\"{name}\"\r\nContent-Type: application/octet-stream\r\n\r\n"
            )
            .as_bytes(),
        );
        payload.extend_from_slice(data);
        payload.extend_from_slice(format!("\r\n--{boundary}--\r\n").as_bytes());
        let content_type = format!("multipart/form-data; boundary={boundary}");
        let resp = support_exchange(
            self,
            Method::Post,
            &path,
            &[],
            Some((&content_type, payload)),
        )?;
        decode_support_json(&resp.body)
    }

    pub fn create_support_staff_attachment_link(
        &self,
        desk_uuid: &str,
        attachment_uuid: &str,
        request: &CreateSupportDownloadLinkInput,
    ) -> SupportResult<SupportDownloadLink> {
        let base = desk_path(desk_uuid)?;
        let aid = require_non_empty(attachment_uuid, "attachmentUuid")?;
        support_json(
            self,
            Method::Post,
            &format!("{base}/staff/attachments/{}/link", percent_encode(aid)),
            Some(request),
            None,
        )
    }

    pub fn search_support_requesters(
        &self,
        desk_uuid: &str,
        email: Option<&str>,
    ) -> SupportResult<ListSupportRequestersResponse> {
        let base = desk_path(desk_uuid)?;
        let path = api_path(
            format!("{base}/staff/requesters"),
            &[("email", email.map(str::to_owned))],
            None,
        );
        support_json(self, Method::Get, &path, NO_BODY, None)
    }

    pub fn anonymise_support_staff_requester(
        &self,
        desk_uuid: &str,
        requester_uuid: &str,
    ) -> SupportResult<SupportRequester> {
        let base = desk_path(desk_uuid)?;
        let rid = require_non_empty(requester_uuid, "requesterUuid")?;
        support_json(
            self,
            Method::Post,
            &format!("{base}/staff/requesters/{}/anonymise", percent_encode(rid)),
            NO_BODY,
            None,
        )
    }

    pub fn erase_support_staff_account(
        &self,
        desk_uuid: &str,
        account_uuid: &str,
    ) -> SupportResult<SupportErasureSummary> {
        let base = desk_path(desk_uuid)?;
        let aid = require_non_empty(account_uuid, "accountUuid")?;
        support_json(
            self,
            Method::Delete,
            &format!("{base}/staff/accounts/{}", percent_encode(aid)),
            NO_BODY,
            None,
        )
    }

    /// Download a Support Desk attachment using a signed download token.
    pub fn download_support_attachment_by_token(
        &self,
        token: &str,
    ) -> SupportResult<SupportDownloadedAttachment> {
        let tok = require_non_empty(token, "token")?;
        let path = format!("/api/v1/support/downloads/{}", percent_encode(tok));
        let resp = support_exchange(self, Method::Get, &path, &[("Accept", "*/*")], None)?;
        let content_type = resp
            .header("content-type")
            .unwrap_or("application/octet-stream")
            .to_owned();
        let content_disposition = resp.header("content-disposition").map(str::to_owned);
        Ok(SupportDownloadedAttachment {
            content_type,
            content_disposition,
            bytes: resp.body,
        })
    }

    // --- Environment Server Credentials (P0d) ---

    pub fn list_environment_server_credentials(
        &self,
        environment_id: &str,
    ) -> crate::Result<EnvironmentServerCredentialList> {
        let path = format!(
            "/api/v1/admin/environments/{}/server-credentials",
            percent_encode(environment_id)
        );
        self.call(Method::Get, &path, NO_BODY)
    }

    pub fn create_environment_server_credential(
        &self,
        environment_id: &str,
        request: &CreateEnvironmentServerCredentialRequest,
    ) -> crate::Result<EnvironmentServerCredential> {
        let path = format!(
            "/api/v1/admin/environments/{}/server-credentials",
            percent_encode(environment_id)
        );
        self.call(Method::Post, &path, Some(request))
    }

    pub fn update_environment_server_credential(
        &self,
        environment_id: &str,
        client_id: &str,
        request: &UpdateEnvironmentServerCredentialRequest,
    ) -> crate::Result<EnvironmentServerCredentialSummary> {
        let path = format!(
            "/api/v1/admin/environments/{}/server-credentials/{}",
            percent_encode(environment_id),
            percent_encode(client_id)
        );
        self.call(Method::Patch, &path, Some(request))
    }

    pub fn replace_environment_server_credential(
        &self,
        environment_id: &str,
        client_id: &str,
    ) -> crate::Result<EnvironmentServerCredential> {
        let path = format!(
            "/api/v1/admin/environments/{}/server-credentials/{}/replace",
            percent_encode(environment_id),
            percent_encode(client_id)
        );
        self.call(Method::Post, &path, NO_BODY)
    }

    pub fn delete_environment_server_credential(
        &self,
        environment_id: &str,
        client_id: &str,
    ) -> crate::Result<()> {
        let path = format!(
            "/api/v1/admin/environments/{}/server-credentials/{}",
            percent_encode(environment_id),
            percent_encode(client_id)
        );
        self.call(Method::Delete, &path, NO_BODY)
    }
}

fn desk_path(desk_uuid: &str) -> SupportResult<String> {
    let trimmed = require_non_empty(desk_uuid, "deskUuid")?;
    Ok(format!("/api/v1/support/desks/{}", percent_encode(trimmed)))
}

fn require_non_empty<'a>(value: &'a str, label: &str) -> SupportResult<&'a str> {
    let trimmed = value.trim();
    if trimmed.is_empty() {
        return Err(invalid_support_input(&format!("{label} is required")));
    }
    Ok(trimmed)
}

fn invalid_support_input(msg: &str) -> Box<SupportError> {
    Box::new(SupportError {
        status: Some(400),
        code: "invalid_input".to_owned(),
        detail: msg.to_owned(),
        trace_id: None,
        retry_after_seconds: None,
        problem: None,
        current_last_sequence: None,
        newer_messages: Vec::new(),
    })
}

fn support_json<T: DeserializeOwned>(
    client: &CustdClient,
    method: Method,
    path: &str,
    body: Option<&impl Serialize>,
    idempotency_key: Option<&str>,
) -> SupportResult<T> {
    let encoded = match body {
        Some(value) => Some((
            "application/json",
            serde_json::to_vec(value).map_err(|e| invalid_support_input(&e.to_string()))?,
        )),
        None => None,
    };
    let mut extra = Vec::new();
    if let Some(key) = idempotency_key.map(str::trim).filter(|k| !k.is_empty()) {
        extra.push((IDEMPOTENCY_KEY, key));
    }
    let resp = support_exchange(client, method, path, &extra, encoded)?;
    decode_support_json(&resp.body)
}

fn support_void(
    client: &CustdClient,
    method: Method,
    path: &str,
    body: Option<&impl Serialize>,
    idempotency_key: Option<&str>,
) -> SupportResult<()> {
    let encoded = match body {
        Some(value) => Some((
            "application/json",
            serde_json::to_vec(value).map_err(|e| invalid_support_input(&e.to_string()))?,
        )),
        None => None,
    };
    let mut extra = Vec::new();
    if let Some(key) = idempotency_key.map(str::trim).filter(|k| !k.is_empty()) {
        extra.push((IDEMPOTENCY_KEY, key));
    }
    support_exchange(client, method, path, &extra, encoded)?;
    Ok(())
}

fn support_exchange(
    client: &CustdClient,
    method: Method,
    path: &str,
    extra: &[(&'static str, &str)],
    content: Option<(&str, Vec<u8>)>,
) -> SupportResult<HttpResponse> {
    let resp = client
        .exchange_bytes(method, path, extra, content)
        .map_err(|err| {
            Box::new(SupportError {
                status: None,
                code: SUPPORT_CODE_UNAVAILABLE.to_owned(),
                detail: err.to_string(),
                trace_id: None,
                retry_after_seconds: None,
                problem: None,
                current_last_sequence: None,
                newer_messages: Vec::new(),
            })
        })?;
    if (200..300).contains(&resp.status) {
        return Ok(resp);
    }
    Err(Box::new(build_support_error(&resp)))
}

fn decode_support_json<T: DeserializeOwned>(body: &[u8]) -> SupportResult<T> {
    serde_json::from_slice(body).map_err(|e| {
        Box::new(SupportError {
            status: Some(200),
            code: "decode_error".to_owned(),
            detail: e.to_string(),
            trace_id: None,
            retry_after_seconds: None,
            problem: None,
            current_last_sequence: None,
            newer_messages: Vec::new(),
        })
    })
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct TicketChangedExtra {
    #[serde(default)]
    current_last_sequence: Option<i64>,
    #[serde(default, deserialize_with = "null_as_empty")]
    newer_messages: Vec<SupportStaffMessage>,
}

fn build_support_error(resp: &HttpResponse) -> SupportError {
    let problem = serde_json::from_slice::<Problem>(&resp.body)
        .ok()
        .map(Box::new);
    let code = problem
        .as_ref()
        .and_then(|p| p.code.as_deref())
        .filter(|c| !c.trim().is_empty())
        .map(|c| c.trim().to_owned())
        .unwrap_or_else(|| {
            if resp.status >= 500 {
                SUPPORT_CODE_UNAVAILABLE.to_owned()
            } else {
                "request_failed".to_owned()
            }
        });
    let detail = problem
        .as_ref()
        .and_then(|p| p.detail.as_deref())
        .filter(|d| !d.trim().is_empty())
        .map(|d| d.trim().to_owned())
        .or_else(|| {
            problem
                .as_ref()
                .map(|p| p.title.trim().to_owned())
                .filter(|t| !t.is_empty())
        })
        .unwrap_or_else(|| format!("HTTP {}", resp.status));
    let trace_id = problem.as_ref().and_then(|p| p.trace_id.clone());
    let retry_after_seconds = resp
        .header("retry-after")
        .and_then(|v| v.trim().parse::<u64>().ok())
        .filter(|&v| v > 0);

    let (current_last_sequence, newer_messages) = if code == SUPPORT_CODE_TICKET_CHANGED {
        serde_json::from_slice::<TicketChangedExtra>(&resp.body)
            .map(|e| (e.current_last_sequence, e.newer_messages))
            .unwrap_or((None, Vec::new()))
    } else {
        (None, Vec::new())
    };

    SupportError {
        status: Some(resp.status),
        code,
        detail,
        trace_id,
        retry_after_seconds,
        problem,
        current_last_sequence,
        newer_messages,
    }
}

//! The signed-in company's own help tickets with Custd (`/api/v1/account/help/tickets`).
//!
//! The caller is a signed-in company member; Custd resolves the company and the user from the
//! access token. Request and response shapes follow the admin-api OpenAPI document.

use serde::{Deserialize, Serialize};

use crate::Result;
use crate::api_path::{NO_BODY, api_path};
use crate::client::{CustdClient, IDEMPOTENCY_KEY};
use crate::measurement::null_as_empty;
use crate::support_desk::{
    ListSupportTicketsResponse, OpenSupportTicketResponse, SupportPublicMessage,
    SupportPublicTicketSummary,
};
use crate::transport::{Method, percent_encode};

const ACCOUNT_HELP_TICKETS: &str = "/api/v1/account/help/tickets";

/// The ticket states the list can be narrowed to.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub enum AccountHelpTicketStatus {
    WaitingOnSupport,
    WaitingOnRequester,
    Resolved,
    Closed,
}

impl AccountHelpTicketStatus {
    /// The wire value.
    pub fn as_str(self) -> &'static str {
        match self {
            Self::WaitingOnSupport => "waiting_on_support",
            Self::WaitingOnRequester => "waiting_on_requester",
            Self::Resolved => "resolved",
            Self::Closed => "closed",
        }
    }
}

/// Narrows and pages the help ticket list.
#[derive(Debug, Clone, PartialEq, Eq, Default)]
pub struct AccountHelpTicketQuery {
    pub status: Option<AccountHelpTicketStatus>,
    /// 1 to 100; 50 when unset.
    pub limit: Option<i64>,
    /// `next_cursor` from the previous page.
    pub cursor: Option<String>,
}

/// One help ticket with its public messages.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AccountHelpTicketDetail {
    pub ticket: SupportPublicTicketSummary,
    #[serde(default, deserialize_with = "null_as_empty")]
    pub participants: Vec<AccountHelpParticipant>,
    #[serde(default, deserialize_with = "null_as_empty")]
    pub links: Vec<AccountHelpTicketLink>,
    #[serde(default, deserialize_with = "null_as_empty")]
    pub messages: Vec<SupportPublicMessage>,
}

/// One person on a help ticket.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AccountHelpParticipant {
    pub requester_uuid: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub user_id: Option<String>,
    pub name: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub email: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub email_verified: Option<bool>,
    pub created_at: String,
}

/// Something a help ticket is about.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AccountHelpTicketLink {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub link_uuid: Option<String>,
    pub kind: String,
    pub id: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub label: Option<String>,
    pub url: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub created_at: Option<String>,
}

/// Something to attach to a new help ticket.
#[derive(Debug, Clone, PartialEq, Eq, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AccountHelpTicketLinkInput {
    pub kind: String,
    pub id: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub label: Option<String>,
    pub url: String,
}

/// Opens a help ticket.
#[derive(Debug, Clone, PartialEq, Eq, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct OpenAccountHelpTicketRequest {
    pub subject: String,
    pub text: String,
    #[serde(
        default,
        deserialize_with = "null_as_empty",
        skip_serializing_if = "Vec::is_empty"
    )]
    pub links: Vec<AccountHelpTicketLinkInput>,
}

/// Adds a message to a help ticket.
#[derive(Debug, Clone, PartialEq, Eq, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ReplyAccountHelpTicketRequest {
    pub text: String,
}

/// Moves the signed-in user's read marker to `last_read_sequence`.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MarkAccountHelpTicketReadRequest {
    pub last_read_sequence: i64,
}

impl CustdClient {
    /// List the signed-in company's help tickets.
    pub fn list_account_help_tickets(
        &self,
        query: &AccountHelpTicketQuery,
    ) -> Result<ListSupportTicketsResponse> {
        let path = api_path(
            ACCOUNT_HELP_TICKETS.to_owned(),
            &[
                (
                    "status",
                    query.status.map(|status| status.as_str().to_owned()),
                ),
                ("limit", query.limit.map(|limit| limit.to_string())),
                ("cursor", query.cursor.clone()),
            ],
            None,
        );
        self.call(Method::Get, &path, NO_BODY)
    }

    /// Open a help ticket. Repeating an `idempotency_key` returns the ticket it first opened.
    pub fn open_account_help_ticket(
        &self,
        request: &OpenAccountHelpTicketRequest,
        idempotency_key: Option<&str>,
    ) -> Result<OpenSupportTicketResponse> {
        self.call_with_headers(
            Method::Post,
            ACCOUNT_HELP_TICKETS,
            &idempotency_headers(idempotency_key),
            Some(request),
        )
    }

    /// Read one help ticket and its public messages.
    pub fn get_account_help_ticket(&self, ticket_uuid: &str) -> Result<AccountHelpTicketDetail> {
        self.call(Method::Get, &ticket_path(ticket_uuid, ""), NO_BODY)
    }

    /// Reply to a help ticket. Repeating an `idempotency_key` returns the message it first added.
    pub fn reply_account_help_ticket(
        &self,
        ticket_uuid: &str,
        request: &ReplyAccountHelpTicketRequest,
        idempotency_key: Option<&str>,
    ) -> Result<SupportPublicMessage> {
        self.call_with_headers(
            Method::Post,
            &ticket_path(ticket_uuid, "/messages"),
            &idempotency_headers(idempotency_key),
            Some(request),
        )
    }

    /// Resolve a help ticket.
    pub fn resolve_account_help_ticket(
        &self,
        ticket_uuid: &str,
    ) -> Result<SupportPublicTicketSummary> {
        self.call(Method::Post, &ticket_path(ticket_uuid, "/resolve"), NO_BODY)
    }

    /// Update the signed-in user's read marker on a help ticket.
    pub fn mark_account_help_ticket_read(
        &self,
        ticket_uuid: &str,
        request: &MarkAccountHelpTicketReadRequest,
    ) -> Result<()> {
        self.call(
            Method::Put,
            &ticket_path(ticket_uuid, "/read"),
            Some(request),
        )
    }
}

fn ticket_path(ticket_uuid: &str, action: &str) -> String {
    format!(
        "{ACCOUNT_HELP_TICKETS}/{}{action}",
        percent_encode(ticket_uuid)
    )
}

fn idempotency_headers(key: Option<&str>) -> Vec<(&'static str, &str)> {
    key.map(|key| (IDEMPOTENCY_KEY, key)).into_iter().collect()
}

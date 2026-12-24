//! Sorting support tickets: tags, saved replies, priority, snooze and merge.

use serde::{Deserialize, Serialize};

use crate::api_path::NO_BODY;
use crate::client::CustdClient;
use crate::support_desk::{
    SupportResult, SupportStaffTicket, desk_path, require_non_empty, support_json,
    support_path_value, support_void,
};
use crate::transport::Method;
use crate::wire::null_as_empty;

/// Another ticket of the same customer.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SupportTicketRef {
    pub ticket_uuid: String,
    pub number: i64,
    pub subject: String,
}

/// A tag on a ticket.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SupportTag {
    pub tag_uuid: String,
    pub name: String,
}

/// One of a desk's tags, with the number of tickets that have it.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SupportDeskTag {
    pub tag_uuid: String,
    pub name: String,
    pub ticket_count: i64,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ListSupportTagsResponse {
    #[serde(default, deserialize_with = "null_as_empty")]
    pub tags: Vec<SupportDeskTag>,
}

/// Gives a tag another name on every ticket that has it.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RenameSupportTagRequest {
    pub name: String,
}

/// Tags to add and remove by name. A new name is created.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ChangeSupportTicketTagsRequest {
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub add: Vec<String>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub remove: Vec<String>,
}

/// The tags a ticket has after a change.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SupportTicketTagsResponse {
    #[serde(default, deserialize_with = "null_as_empty")]
    pub tags: Vec<SupportTag>,
}

/// A text the team sends often.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SupportSavedReply {
    pub saved_reply_uuid: String,
    pub title: String,
    pub text: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ListSupportSavedRepliesResponse {
    #[serde(default, deserialize_with = "null_as_empty")]
    pub saved_replies: Vec<SupportSavedReply>,
}

/// The whole of a saved reply. Fill in `{name}` yourself before sending its text.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SupportSavedReplyRequest {
    pub title: String,
    pub text: String,
}

/// `urgent` puts a ticket first among those waiting; `normal` clears it.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SetSupportTicketPriorityRequest {
    pub priority: String,
}

/// `until` is an RFC 3339 time in the next year.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SnoozeSupportTicketRequest {
    pub until: String,
}

/// The ticket to keep, which must belong to the same customer.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MergeSupportTicketRequest {
    pub into_ticket_uuid: String,
}

impl CustdClient {
    pub fn list_support_tags(&self, desk_uuid: &str) -> SupportResult<ListSupportTagsResponse> {
        support_json(
            self,
            Method::Get,
            &format!("{}/tags", desk_path(desk_uuid)?),
            NO_BODY,
            None,
        )
    }

    /// Renames a tag on every ticket that has it.
    pub fn rename_support_tag(
        &self,
        desk_uuid: &str,
        tag_uuid: &str,
        request: &RenameSupportTagRequest,
    ) -> SupportResult<SupportDeskTag> {
        support_json(
            self,
            Method::Patch,
            &desk_item_path(desk_uuid, "tags", tag_uuid, "tagUuid")?,
            Some(request),
            None,
        )
    }

    /// Takes a tag off every ticket and removes it.
    pub fn delete_support_tag(&self, desk_uuid: &str, tag_uuid: &str) -> SupportResult<()> {
        support_void(
            self,
            Method::Delete,
            &desk_item_path(desk_uuid, "tags", tag_uuid, "tagUuid")?,
            NO_BODY,
            None,
        )
    }

    pub fn change_support_ticket_tags(
        &self,
        desk_uuid: &str,
        ticket_uuid: &str,
        request: &ChangeSupportTicketTagsRequest,
    ) -> SupportResult<SupportTicketTagsResponse> {
        support_json(
            self,
            Method::Post,
            &ticket_path(desk_uuid, ticket_uuid, "tags")?,
            Some(request),
            None,
        )
    }

    pub fn list_support_saved_replies(
        &self,
        desk_uuid: &str,
    ) -> SupportResult<ListSupportSavedRepliesResponse> {
        support_json(
            self,
            Method::Get,
            &format!("{}/saved-replies", desk_path(desk_uuid)?),
            NO_BODY,
            None,
        )
    }

    pub fn create_support_saved_reply(
        &self,
        desk_uuid: &str,
        request: &SupportSavedReplyRequest,
    ) -> SupportResult<SupportSavedReply> {
        support_json(
            self,
            Method::Post,
            &format!("{}/saved-replies", desk_path(desk_uuid)?),
            Some(request),
            None,
        )
    }

    pub fn update_support_saved_reply(
        &self,
        desk_uuid: &str,
        saved_reply_uuid: &str,
        request: &SupportSavedReplyRequest,
    ) -> SupportResult<SupportSavedReply> {
        support_json(
            self,
            Method::Patch,
            &desk_item_path(
                desk_uuid,
                "saved-replies",
                saved_reply_uuid,
                "savedReplyUuid",
            )?,
            Some(request),
            None,
        )
    }

    /// Removes a saved reply. Messages sent with it stay.
    pub fn delete_support_saved_reply(
        &self,
        desk_uuid: &str,
        saved_reply_uuid: &str,
    ) -> SupportResult<()> {
        support_void(
            self,
            Method::Delete,
            &desk_item_path(
                desk_uuid,
                "saved-replies",
                saved_reply_uuid,
                "savedReplyUuid",
            )?,
            NO_BODY,
            None,
        )
    }

    /// Marks a ticket urgent or normal. The customer is not told.
    pub fn set_support_ticket_priority(
        &self,
        desk_uuid: &str,
        ticket_uuid: &str,
        request: &SetSupportTicketPriorityRequest,
    ) -> SupportResult<SupportStaffTicket> {
        support_json(
            self,
            Method::Put,
            &ticket_path(desk_uuid, ticket_uuid, "priority")?,
            Some(request),
            None,
        )
    }

    /// Takes a waiting ticket out of sight until a time, or until the customer writes.
    pub fn snooze_support_ticket(
        &self,
        desk_uuid: &str,
        ticket_uuid: &str,
        request: &SnoozeSupportTicketRequest,
    ) -> SupportResult<SupportStaffTicket> {
        support_json(
            self,
            Method::Put,
            &ticket_path(desk_uuid, ticket_uuid, "snooze")?,
            Some(request),
            None,
        )
    }

    /// Brings a snoozed ticket back now.
    pub fn wake_support_ticket(
        &self,
        desk_uuid: &str,
        ticket_uuid: &str,
    ) -> SupportResult<SupportStaffTicket> {
        support_json(
            self,
            Method::Delete,
            &ticket_path(desk_uuid, ticket_uuid, "snooze")?,
            NO_BODY,
            None,
        )
    }

    /// Resolves this ticket and sends everything that arrives for it later to the ticket that is kept.
    pub fn merge_support_ticket(
        &self,
        desk_uuid: &str,
        ticket_uuid: &str,
        request: &MergeSupportTicketRequest,
    ) -> SupportResult<SupportStaffTicket> {
        support_json(
            self,
            Method::Post,
            &ticket_path(desk_uuid, ticket_uuid, "merge")?,
            Some(request),
            None,
        )
    }

    /// Undoes a merge. Messages that already reached the kept ticket stay there.
    pub fn unmerge_support_ticket(
        &self,
        desk_uuid: &str,
        ticket_uuid: &str,
    ) -> SupportResult<SupportStaffTicket> {
        support_json(
            self,
            Method::Post,
            &ticket_path(desk_uuid, ticket_uuid, "unmerge")?,
            NO_BODY,
            None,
        )
    }
}

fn ticket_path(desk_uuid: &str, ticket_uuid: &str, action: &str) -> SupportResult<String> {
    let path = desk_item_path(desk_uuid, "staff/tickets", ticket_uuid, "ticketUuid")?;
    Ok(format!("{path}/{action}"))
}

fn desk_item_path(
    desk_uuid: &str,
    collection: &str,
    item_uuid: &str,
    label: &str,
) -> SupportResult<String> {
    let base = desk_path(desk_uuid)?;
    let item = support_path_value(require_non_empty(item_uuid, label)?)?;
    Ok(format!("{base}/{collection}/{item}"))
}

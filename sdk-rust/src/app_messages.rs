//! The signed-in tenant user's private message archive.
use std::io::Read;

use serde::{Deserialize, Serialize};

use crate::api_path::{NO_BODY, api_path};
use crate::client::{CustdClient, decode};
use crate::measurement::null_as_empty;
use crate::transport::{Method, percent_encode};
use crate::{Error, Result};

pub(crate) const ROOT: &str = "/api/v1/app/messages";
const SOURCE_GENERATION_HEADER: &str = "X-Custd-Source-Generation";
const MAX_MEDIA_BYTES: usize = 10 * 1024 * 1024;
const MAX_CONTEXT_LIMIT: i64 = 100;
const ORIGINAL_TYPES: &[&str] = &["image/jpeg", "image/png", "application/pdf"];
const THUMBNAIL_TYPES: &[&str] = &["image/jpeg", "image/png"];

/// Most messages, mutations, observations or contact addresses one archive write accepts.
pub const APP_MESSAGE_MAX_BATCH_ITEMS: usize = 100;
/// Largest JSON body one archive batch, mutation, observation or contact write accepts.
pub const APP_MESSAGE_MAX_BATCH_BYTES: usize = 2 << 20;

pub const APP_MESSAGE_DIRECTION_INCOMING: &str = "incoming";
pub const APP_MESSAGE_DIRECTION_OUTGOING: &str = "outgoing";

/// `AppMessageImportResult::status` values.
pub const APP_MESSAGE_IMPORT_ACCEPTED: &str = "accepted";
pub const APP_MESSAGE_IMPORT_ALREADY_ACCEPTED: &str = "already_accepted";
/// An archive mutation superseded the source message; no message UUID is returned.
pub const APP_MESSAGE_IMPORT_SUPPRESSED: &str = "suppressed";
pub const APP_MESSAGE_IMPORT_INVALID: &str = "invalid";

/// `AppMessageMutationResult::status` values.
pub const APP_MESSAGE_MUTATION_APPLIED: &str = "applied";
pub const APP_MESSAGE_MUTATION_ALREADY_APPLIED: &str = "already_applied";
pub const APP_MESSAGE_MUTATION_SUPERSEDED: &str = "superseded";
pub const APP_MESSAGE_MUTATION_INVALID: &str = "invalid";

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum AppMessageSource {
    Sms,
    IMessage,
    WhatsApp,
}

impl AppMessageSource {
    fn path(self) -> &'static str {
        match self {
            Self::Sms => "sms",
            Self::IMessage => "imessage",
            Self::WhatsApp => "whatsapp",
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppMessageSession {
    pub company_slug: String,
    pub principal_id: String,
    pub import_allowed: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub whatsapp_source_generation: Option<i64>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum AppMessageConnectorState {
    Active,
    Paused,
    Stale,
    Disconnected,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum AppMessageConnectorAction {
    Pause,
    Resume,
    Disconnect,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum AppMessageConnectorConnection {
    Connecting,
    ImportingHistory,
    Syncing,
    Offline,
    PairAgain,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum AppMessageMutationKind {
    Edit,
    Revoke,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppMessageConnectorControl {
    pub action: AppMessageConnectorAction,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppMessageConnectorReport {
    pub connection_state: AppMessageConnectorConnection,
    pub pending_media: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppMessageConnectorStatus {
    pub state: AppMessageConnectorState,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub grant_id: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub source_generation: Option<i64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub created_at: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub updated_at: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub last_report_at: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub pending_media: Option<i64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub connection_state: Option<AppMessageConnectorConnection>,
}

#[derive(Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppMessageConnectorEnrollment {
    pub status: AppMessageConnectorStatus,
    pub bearer_token: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppMessageConnectorBatch {
    pub source: AppMessageSource,
    pub messages: Vec<AppMessageInput>,
    pub source_generation: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppMessageMutation {
    pub external_id: String,
    pub operation_id: String,
    pub kind: AppMessageMutationKind,
    pub revision: i64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub text: Option<String>,
    /// Revoke only: the provider's message ID. With `chat_address` (and `author_address` in a
    /// group) it suppresses a later sighting from any source, even before Custd saw the message.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub provider_message_id: Option<String>,
    /// Revoke only: the address of the message's chat.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub chat_address: Option<String>,
    /// Revoke only: the message author's address; part of the identity in a group.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub author_address: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppMessageMutationBatch {
    pub source: AppMessageSource,
    pub mutations: Vec<AppMessageMutation>,
    pub source_generation: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppMessageMutationResult {
    pub external_id: String,
    pub operation_id: String,
    pub status: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub error_code: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppMessageMutationBatchResponse {
    #[serde(deserialize_with = "null_as_empty")]
    pub results: Vec<AppMessageMutationResult>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppMessageInput {
    pub external_id: String,
    pub thread_id: Option<String>,
    pub sender: Option<String>,
    #[serde(deserialize_with = "null_as_empty")]
    pub participants: Vec<String>,
    pub timestamp: String,
    pub direction: String,
    pub text: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppMessageBatchRequest {
    pub source: AppMessageSource,
    pub messages: Vec<AppMessageInput>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppMessageImportResult {
    pub external_id: String,
    pub status: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub message_uuid: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub error_code: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AppMessageBatchResponse {
    #[serde(deserialize_with = "null_as_empty")]
    pub results: Vec<AppMessageImportResult>,
}

/// Keeps messages with at least one current attachment of this kind.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum AppMessageAttachmentFilter {
    Any,
    Image,
    Pdf,
    Photo,
    Screenshot,
    Document,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppMessageSearchRequest {
    /// Up to 512 characters: words, a quoted phrase or a whole number. Blank browses.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub query: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub sender: Option<String>,
    /// Only messages this person wrote, under any of their linked addresses.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub person_uuid: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub source: Option<AppMessageSource>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub thread_id: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub from: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub to: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub limit: Option<i64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub cursor: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub attachment: Option<AppMessageAttachmentFilter>,
}

/// What a client shows for an attachment's thumbnail.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum AppMessageThumbnailStatus {
    Pending,
    Ready,
    Failed,
    NotApplicable,
}

/// Thumbnail state of one attachment. When ready, `download_app_message_thumbnail` reads it.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppMessageMediaThumbnail {
    pub status: AppMessageThumbnailStatus,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub content_type: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub width: Option<i64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub height: Option<i64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppMessageMediaMetadata {
    pub media_uuid: String,
    pub content_type: String,
    pub byte_count: i64,
    pub ocr_status: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub ocr_text: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub image_kind: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub ocr_decision: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub text_likelihood: Option<String>,
    pub thumbnail: AppMessageMediaThumbnail,
}

/// One attachment page that matched an archive search.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppMessageAttachmentPageMatch {
    pub media_uuid: String,
    pub page_number: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppMessage {
    pub message_uuid: String,
    pub source: String,
    pub external_id: String,
    pub thread_id: String,
    pub sender: String,
    #[serde(deserialize_with = "null_as_empty")]
    pub participants: Vec<String>,
    pub timestamp: String,
    pub direction: String,
    pub text: String,
    #[serde(
        default,
        deserialize_with = "null_as_empty",
        skip_serializing_if = "Vec::is_empty"
    )]
    pub media: Vec<AppMessageMediaMetadata>,
    #[serde(
        default,
        deserialize_with = "null_as_empty",
        skip_serializing_if = "Vec::is_empty"
    )]
    pub attachment_page_matches: Vec<AppMessageAttachmentPageMatch>,
    /// Who wrote the message; absent until the archive places it.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub author: Option<AppMessageAuthor>,
    /// The merged conversation holding the message; absent until the archive places it.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub conversation: Option<AppMessageConversation>,
}

/// Who wrote a placed message. `display_name` is "You" for the owner, then the linked person's
/// name, the best recorded name or an address.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppMessageAuthor {
    pub actor_uuid: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub person_uuid: Option<String>,
    pub display_name: String,
    #[serde(rename = "self")]
    pub self_: bool,
}

/// The merged chat a placed message belongs to, whichever address it was seen under.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppMessageConversation {
    pub conversation_uuid: String,
    pub display_name: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppMessageSearchResponse {
    #[serde(deserialize_with = "null_as_empty")]
    pub messages: Vec<AppMessage>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub next_cursor: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AppMessageReadResponse {
    pub message: AppMessage,
}

/// The conversation around one message. Without a cursor it returns the message and up to `limit`
/// (1-100, default 20) messages on each side; `before` or `after` loads the next page on that side
/// only, and they cannot be combined.
#[derive(Debug, Clone, Default)]
pub struct AppMessageContextRequest {
    pub message_uuid: String,
    pub limit: Option<i64>,
    pub before: Option<String>,
    pub after: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppMessageContextResponse {
    pub anchor_message_uuid: String,
    /// Messages oldest first.
    #[serde(deserialize_with = "null_as_empty")]
    pub messages: Vec<AppMessage>,
    /// Pass as `before` to load older messages.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub before_cursor: Option<String>,
    /// Pass as `after` to load newer messages.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub after_cursor: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppMessageDeleteSourceResponse {
    pub source: String,
    pub deleted_count: i64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub source_generation: Option<i64>,
}

pub struct AppMessageMediaUpload {
    pub message_uuid: String,
    pub image: Vec<u8>,
}

pub struct AppMessageMediaRef {
    pub message_uuid: String,
    pub media_uuid: String,
}

pub struct AppMessageMedia {
    pub content_type: String,
    /// The file's bytes; an original may be a PDF despite the field name.
    pub image: Vec<u8>,
}

impl CustdClient {
    pub fn app_message_session(&self) -> Result<AppMessageSession> {
        self.call(Method::Get, &format!("{ROOT}/session"), NO_BODY)
    }

    /// Read the signed-in archive owner's connector.
    pub fn get_app_message_connector(&self) -> Result<AppMessageConnectorStatus> {
        self.call(Method::Get, &format!("{ROOT}/connector"), NO_BODY)
    }

    /// Use a human tenant administrator token. The connector bearer is returned once.
    pub fn enroll_app_message_connector(&self) -> Result<AppMessageConnectorEnrollment> {
        self.call(Method::Post, &format!("{ROOT}/connector/enroll"), NO_BODY)
    }

    pub fn control_app_message_connector(
        &self,
        request: &AppMessageConnectorControl,
    ) -> Result<AppMessageConnectorStatus> {
        self.call(
            Method::Post,
            &format!("{ROOT}/connector/control"),
            Some(request),
        )
    }

    /// Verify a connector bearer and read its bound archive generation.
    pub fn app_message_connector_session(&self) -> Result<AppMessageSession> {
        self.call(Method::Get, &format!("{ROOT}/connector/session"), NO_BODY)
    }

    /// Report connection state using the connector bearer.
    pub fn report_app_message_connector(
        &self,
        request: &AppMessageConnectorReport,
    ) -> Result<AppMessageConnectorStatus> {
        self.call(
            Method::Post,
            &format!("{ROOT}/connector/report"),
            Some(request),
        )
    }

    /// Apply native edits or revocations using the connector bearer.
    pub fn mutate_app_messages(
        &self,
        request: &AppMessageMutationBatch,
    ) -> Result<AppMessageMutationBatchResponse> {
        self.call(Method::Post, &format!("{ROOT}/mutations"), Some(request))
    }

    /// Import native messages using a connector bearer and its source generation.
    pub fn import_app_connector_messages(
        &self,
        request: &AppMessageConnectorBatch,
    ) -> Result<AppMessageBatchResponse> {
        self.call(Method::Post, &format!("{ROOT}/batch"), Some(request))
    }

    pub fn import_app_messages(
        &self,
        request: &AppMessageBatchRequest,
    ) -> Result<AppMessageBatchResponse> {
        self.call(Method::Post, &format!("{ROOT}/batch"), Some(request))
    }

    pub fn search_app_messages(
        &self,
        request: &AppMessageSearchRequest,
    ) -> Result<AppMessageSearchResponse> {
        self.call(Method::Post, &format!("{ROOT}/search"), Some(request))
    }

    pub fn get_app_message(&self, message_uuid: &str) -> Result<AppMessageReadResponse> {
        self.call(
            Method::Get,
            &format!("{ROOT}/{}", percent_encode(message_uuid)),
            NO_BODY,
        )
    }

    /// Read the conversation around one archived message, oldest first.
    pub fn app_message_context(
        &self,
        request: &AppMessageContextRequest,
    ) -> Result<AppMessageContextResponse> {
        let filled = |value: &Option<String>| value.as_deref().is_some_and(|v| !v.is_empty());
        if filled(&request.before) && filled(&request.after) {
            return Err(Error::InvalidInput(
                "archive context takes before or after, not both".to_owned(),
            ));
        }
        if request
            .limit
            .is_some_and(|limit| !(1..=MAX_CONTEXT_LIMIT).contains(&limit))
        {
            return Err(Error::InvalidInput(format!(
                "archive context limit must be 1 to {MAX_CONTEXT_LIMIT}"
            )));
        }
        let path = api_path(
            format!("{ROOT}/{}/context", percent_encode(&request.message_uuid)),
            &[
                ("limit", request.limit.map(|limit| limit.to_string())),
                ("before", request.before.clone()),
                ("after", request.after.clone()),
            ],
            None,
        );
        self.call(Method::Get, &path, NO_BODY)
    }

    pub fn delete_app_message_source(
        &self,
        source: AppMessageSource,
    ) -> Result<AppMessageDeleteSourceResponse> {
        self.call(
            Method::Delete,
            &format!("{ROOT}/sources/{}", source.path()),
            NO_BODY,
        )
    }

    pub fn upload_app_message_media(
        &self,
        upload: AppMessageMediaUpload,
    ) -> Result<AppMessageMediaMetadata> {
        self.upload_archive_media(upload, None)
    }

    /// Upload native media using a connector bearer and its source generation.
    pub fn upload_app_connector_media(
        &self,
        upload: AppMessageMediaUpload,
        source_generation: i64,
    ) -> Result<AppMessageMediaMetadata> {
        if source_generation < 1 {
            return Err(Error::InvalidInput(
                "archive source generation must be positive".into(),
            ));
        }
        self.upload_archive_media(upload, Some(source_generation))
    }

    fn upload_archive_media(
        &self,
        upload: AppMessageMediaUpload,
        source_generation: Option<i64>,
    ) -> Result<AppMessageMediaMetadata> {
        if upload.image.is_empty() || upload.image.len() > MAX_MEDIA_BYTES {
            return Err(Error::InvalidInput(
                "archive image must contain 1 byte to 10 MiB".into(),
            ));
        }
        let path = format!("{ROOT}/{}/media", percent_encode(&upload.message_uuid));
        let generation = source_generation.map(|value| value.to_string());
        let headers: Vec<_> = generation
            .as_deref()
            .map(|value| (SOURCE_GENERATION_HEADER, value))
            .into_iter()
            .collect();
        let response = self.send_bytes_with_headers(
            Method::Put,
            &path,
            &headers,
            Some(("application/octet-stream", upload.image)),
        )?;
        decode(&response.body)
    }

    /// Read one original attachment: a JPEG, PNG or PDF, named by the server's content type.
    pub fn download_app_message_media(
        &self,
        reference: &AppMessageMediaRef,
    ) -> Result<AppMessageMedia> {
        self.download_archive_file(&media_path(reference), "archive attachment", ORIGINAL_TYPES)
    }

    /// Read the verified thumbnail of one archive image; Custd answers not found until it exists.
    pub fn download_app_message_thumbnail(
        &self,
        reference: &AppMessageMediaRef,
    ) -> Result<AppMessageMedia> {
        let path = format!("{}/thumbnail", media_path(reference));
        self.download_archive_file(&path, "archive thumbnail", THUMBNAIL_TYPES)
    }

    fn download_archive_file(
        &self,
        path: &str,
        noun: &str,
        allowed: &[&str],
    ) -> Result<AppMessageMedia> {
        let response = self.stream_get(path)?;
        let content_type = match response.header("Content-Type") {
            Some(content_type) if allowed.contains(&content_type) => content_type.to_owned(),
            _ => {
                return Err(Error::InvalidResponse(format!(
                    "{noun} must be one of {}",
                    allowed.join(", ")
                )));
            }
        };
        let mut image = Vec::new();
        response
            .body
            .take((MAX_MEDIA_BYTES + 1) as u64)
            .read_to_end(&mut image)
            .map_err(|error| Error::Transport(error.to_string()))?;
        if image.is_empty() || image.len() > MAX_MEDIA_BYTES {
            return Err(Error::InvalidResponse(format!(
                "{noun} must contain 1 byte to 10 MiB"
            )));
        }
        Ok(AppMessageMedia {
            content_type,
            image,
        })
    }
}

fn media_path(reference: &AppMessageMediaRef) -> String {
    format!(
        "{ROOT}/{}/media/{}",
        percent_encode(&reference.message_uuid),
        percent_encode(&reference.media_uuid)
    )
}

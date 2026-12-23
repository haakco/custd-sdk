//! App-scoped transactional email/SMS templates, SMS provider settings, preview rendering,
//! delivery scheduling/cancellation, and status lookups (`/v1/app-notifications/{slug}/...`).
//!
//! These routes live at `/v1/app-notifications/...` on the server root rather than `/api/v1/...`.

use std::collections::BTreeMap;
use std::fmt;

use serde::{Deserialize, Serialize};
use serde_json::Value;

use crate::Result;
use crate::api_path::{NO_BODY, api_path};
use crate::client::CustdClient;
use crate::measurement::null_as_empty;
use crate::notification_webhooks::NotificationDeliveryAttempt;
use crate::transport::{Method, percent_encode};

/// Request creating an immutable app notification template version.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreateAppNotificationTemplateRequest {
    pub template_key: String,
    pub channel: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub subject_template: Option<String>,
    pub body_template: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub html_template: Option<String>,
    pub declared_variables: Vec<String>,
}

/// One immutable version of an app notification template.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppNotificationTemplate {
    pub id: String,
    pub app_slug: String,
    pub project_id: String,
    pub environment_id: String,
    pub template_key: String,
    pub version: i64,
    pub channel: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub subject_template: Option<String>,
    pub body_template: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub html_template: Option<String>,
    #[serde(default, deserialize_with = "null_as_empty")]
    pub declared_variables: Vec<String>,
    pub digest_sha256: String,
    pub created_at: String,
}

/// List of app notification templates for one hosted app.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppNotificationTemplateList {
    #[serde(default, deserialize_with = "null_as_empty")]
    pub templates: Vec<AppNotificationTemplate>,
}

/// Request preview-rendering an app notification template.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppNotificationTemplatePreviewRequest {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub template_key: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub version: Option<i64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub variables: Option<BTreeMap<String, Value>>,
}

/// Rendered preview output for an app notification template.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RenderedAppNotificationTemplate {
    pub channel: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub subject: Option<String>,
    pub text: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub html: Option<String>,
}

/// Request creating or updating an app's SMS provider settings.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpsertAppSMSProviderRequest {
    pub provider_slug: String,
    pub secret_id: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub api_base_url: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub sender_id: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub rate_limit_per_minute: Option<i64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub daily_cap: Option<i64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub enabled: Option<bool>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub rotate_callback: Option<bool>,
}

/// Configured SMS provider view for an app. `callback_token` is redacted in `Debug`.
#[derive(Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppSMSProviderView {
    pub id: String,
    pub app_slug: String,
    pub project_id: String,
    pub environment_id: String,
    pub provider_slug: String,
    pub secret_id: String,
    pub api_base_url: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub sender_id: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub callback_token: Option<String>,
    pub rate_limit_per_minute: i64,
    pub daily_cap: i64,
    pub enabled: bool,
    pub created_at: String,
    pub updated_at: String,
}

impl fmt::Debug for AppSMSProviderView {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.debug_struct("AppSMSProviderView")
            .field("id", &self.id)
            .field("app_slug", &self.app_slug)
            .field("project_id", &self.project_id)
            .field("environment_id", &self.environment_id)
            .field("provider_slug", &self.provider_slug)
            .field("secret_id", &self.secret_id)
            .field("api_base_url", &self.api_base_url)
            .field("sender_id", &self.sender_id)
            .field(
                "callback_token",
                &self.callback_token.as_ref().map(|_| "<redacted>"),
            )
            .field("rate_limit_per_minute", &self.rate_limit_per_minute)
            .field("daily_cap", &self.daily_cap)
            .field("enabled", &self.enabled)
            .field("created_at", &self.created_at)
            .field("updated_at", &self.updated_at)
            .finish()
    }
}

/// Request sending or scheduling an app notification.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppNotificationSendRequest {
    pub template_key: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub version: Option<i64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub recipient_email: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub recipient_phone: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub variables: Option<BTreeMap<String, Value>>,
    pub source_key: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub scheduled_at: Option<String>,
}

/// Receipt returned when an app notification is accepted or scheduled.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppNotificationSendResult {
    pub message_uuid: String,
    pub delivery_uuid: String,
    pub source_key: String,
    pub channel: String,
    pub template_key: String,
    pub template_version: i64,
    pub state: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub scheduled_at: Option<String>,
}

/// Request cancelling a scheduled app notification by idempotency `source_key`.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppNotificationCancelRequest {
    pub source_key: String,
}

/// Receipt returned when a scheduled app notification is cancelled.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppNotificationCancelResult {
    pub message_uuid: String,
    pub delivery_uuid: String,
    pub source_key: String,
    pub state: String,
    pub cancelled_at: String,
}

/// Delivery status record for an app notification identified by `source_key`.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppNotificationDeliveryStatus {
    pub message_uuid: String,
    pub delivery_uuid: String,
    pub source_key: String,
    pub app_slug: String,
    pub channel: String,
    pub state: String,
    pub attempt_count: i64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub scheduled_at: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub sent_at: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub cancelled_at: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub terminal_at: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub provider_message_id: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub provider_receipt_at: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub last_error_class: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub failure_reason: Option<String>,
    pub created_at: String,
    pub updated_at: String,
    #[serde(
        default,
        deserialize_with = "null_as_empty",
        skip_serializing_if = "Vec::is_empty"
    )]
    pub attempts: Vec<NotificationDeliveryAttempt>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub bounced_at: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub last_provider_status: Option<i64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub next_action: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub provider_delivery_status: Option<String>,
}

impl CustdClient {
    /// Creates an immutable version of an app notification template.
    pub fn create_app_notification_template(
        &self,
        slug: &str,
        request: &CreateAppNotificationTemplateRequest,
    ) -> Result<AppNotificationTemplate> {
        let path = format!("/v1/app-notifications/{}/templates", percent_encode(slug));
        self.call(Method::Post, &path, Some(request))
    }

    /// Lists app notification templates for one hosted app.
    pub fn list_app_notification_templates(
        &self,
        slug: &str,
    ) -> Result<AppNotificationTemplateList> {
        let path = format!("/v1/app-notifications/{}/templates", percent_encode(slug));
        self.call(Method::Get, &path, NO_BODY)
    }

    /// Fetches the latest (or specified) version of an app notification template.
    pub fn get_app_notification_template(
        &self,
        slug: &str,
        template_key: &str,
        version: Option<i64>,
    ) -> Result<AppNotificationTemplate> {
        let path = api_path(
            format!(
                "/v1/app-notifications/{}/templates/{}",
                percent_encode(slug),
                percent_encode(template_key)
            ),
            &[("version", version.map(|n| n.to_string()))],
            None,
        );
        self.call(Method::Get, &path, NO_BODY)
    }

    /// Fetches a specific immutable version of an app notification template.
    pub fn get_app_notification_template_version(
        &self,
        slug: &str,
        template_key: &str,
        version: i64,
    ) -> Result<AppNotificationTemplate> {
        let path = format!(
            "/v1/app-notifications/{}/templates/{}/versions/{}",
            percent_encode(slug),
            percent_encode(template_key),
            version
        );
        self.call(Method::Get, &path, NO_BODY)
    }

    /// Preview-renders an app notification template selected by the request body.
    pub fn preview_app_notification_template(
        &self,
        slug: &str,
        request: &AppNotificationTemplatePreviewRequest,
    ) -> Result<RenderedAppNotificationTemplate> {
        let path = format!("/v1/app-notifications/{}/preview", percent_encode(slug));
        self.call(Method::Post, &path, Some(request))
    }

    /// Preview-renders an app notification template addressed by its key in the path.
    pub fn preview_app_notification_template_by_key(
        &self,
        slug: &str,
        template_key: &str,
        request: &AppNotificationTemplatePreviewRequest,
    ) -> Result<RenderedAppNotificationTemplate> {
        let path = format!(
            "/v1/app-notifications/{}/templates/{}/preview",
            percent_encode(slug),
            percent_encode(template_key)
        );
        self.call(Method::Post, &path, Some(request))
    }

    /// Reads the SMS provider settings for a hosted app.
    pub fn get_app_sms_provider(&self, slug: &str) -> Result<AppSMSProviderView> {
        let path = format!(
            "/v1/app-notifications/{}/sms-provider",
            percent_encode(slug)
        );
        self.call(Method::Get, &path, NO_BODY)
    }

    /// Creates or updates the SMS provider settings for a hosted app.
    pub fn upsert_app_sms_provider(
        &self,
        slug: &str,
        request: &UpsertAppSMSProviderRequest,
    ) -> Result<AppSMSProviderView> {
        let path = format!(
            "/v1/app-notifications/{}/sms-provider",
            percent_encode(slug)
        );
        self.call(Method::Put, &path, Some(request))
    }

    /// Sends or schedules an app notification.
    pub fn send_app_notification(
        &self,
        slug: &str,
        request: &AppNotificationSendRequest,
    ) -> Result<AppNotificationSendResult> {
        let path = format!("/v1/app-notifications/{}/send", percent_encode(slug));
        self.call(Method::Post, &path, Some(request))
    }

    /// Cancels a scheduled app notification by idempotency source key.
    pub fn cancel_app_notification(
        &self,
        slug: &str,
        request: &AppNotificationCancelRequest,
    ) -> Result<AppNotificationCancelResult> {
        let path = format!("/v1/app-notifications/{}/cancel", percent_encode(slug));
        self.call(Method::Post, &path, Some(request))
    }

    /// Reads delivery status for an app notification by idempotency source key.
    pub fn get_app_notification_status(
        &self,
        slug: &str,
        source_key: &str,
    ) -> Result<AppNotificationDeliveryStatus> {
        let path = format!(
            "/v1/app-notifications/{}/deliveries/{}",
            percent_encode(slug),
            percent_encode(source_key)
        );
        self.call(Method::Get, &path, NO_BODY)
    }
}

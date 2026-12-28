//! Wire DTOs and constants for alerts on an app item: rules that fire once each time their
//! condition becomes true, signed webhooks and Slack incoming webhooks, the signed-in owner's email
//! subscription, and the deliveries they made.

use std::fmt;

use serde::{Deserialize, Serialize};

use crate::wire::null_as_empty;

pub const APP_ALERT_RULE_DEADLINE_PROBABILITY_BELOW: &str = "deadline_probability_below";
pub const APP_ALERT_RULE_TARGET_REACHED: &str = "target_reached";
pub const APP_ALERT_RULE_ESTIMATE_STALE: &str = "estimate_stale";
pub const APP_ALERT_RULE_FORECAST_MOVED_INSIDE_TARGET: &str = "forecast_moved_inside_target";

/// A destination that posts signed Custd JSON.
pub const APP_ALERT_DESTINATION_WEBHOOK: &str = "webhook";
/// A destination that posts a Slack message to a Slack incoming webhook.
pub const APP_ALERT_DESTINATION_SLACK: &str = "slack";

/// 422: the signed-in user has no verified email address to send alerts to.
pub const APP_ALERT_NO_VERIFIED_EMAIL: &str = "app_alert_no_verified_email";
/// 503: the user's email address could not be checked right now; retry.
pub const APP_ALERT_EMAIL_CHECK_UNAVAILABLE: &str = "app_alert_email_check_unavailable";
/// 422: the item holds as many rules, webhooks or subscriptions as it may.
pub const APP_ALERT_LIMIT: &str = "app_alert_limit";

/// A rule's type and parameters.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppAlertRuleSpec {
    /// One of the `APP_ALERT_RULE_*` types.
    #[serde(rename = "type")]
    pub rule_type: String,
    /// Chance from 0 to 1 (exclusive); `deadline_probability_below` only.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub threshold: Option<f64>,
    /// Days without a new estimate, 1 to 365; `estimate_stale` only.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub stale_days: Option<i64>,
}

/// One rule and the state it last saw. It fires again only after `condition_met` clears.
#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppAlertRule {
    pub rule_uuid: String,
    #[serde(flatten)]
    pub spec: AppAlertRuleSpec,
    pub condition_met: bool,
    pub crossings: i64,
    pub created_at: String,
}

/// One destination. For Slack the endpoint is only a hint of the sealed URL.
#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppAlertWebhook {
    pub webhook_uuid: String,
    /// [`APP_ALERT_DESTINATION_WEBHOOK`] or [`APP_ALERT_DESTINATION_SLACK`].
    pub kind: String,
    pub endpoint: String,
    pub created_at: String,
}

/// A new webhook and its signing secret, shown only this once. Each delivery carries
/// `X-Custd-Signature: v1=<hex HMAC-SHA256 of "<timestamp>.<body>">` under the secret, which
/// [`verify_custd_notification_signature`](crate::verify_custd_notification_signature) checks.
#[derive(Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppAlertWebhookCreated {
    pub webhook: AppAlertWebhook,
    pub signing_secret: String,
}

/// The signed-in user's email subscription; the address is their verified one.
#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppAlertSubscription {
    pub subscription_uuid: String,
    pub created_at: String,
}

/// Everything an owner manages on the item's alerts.
#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppAlertSettings {
    #[serde(default, deserialize_with = "null_as_empty")]
    pub rules: Vec<AppAlertRule>,
    #[serde(default, deserialize_with = "null_as_empty")]
    pub webhooks: Vec<AppAlertWebhook>,
    /// The signed-in caller's own subscription, if any.
    pub subscription: Option<AppAlertSubscription>,
    /// Whether this deployment can deliver webhooks and email at all.
    pub delivery_available: bool,
}

/// One delivery of one rule crossing to one destination. `channel` is `webhook`, `slack` or `email`;
/// `outcome` is `pending`, `sent` or `failed`.
#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppAlertDelivery {
    /// Matches the webhook's `X-Custd-Delivery-Id`.
    pub delivery_uuid: String,
    pub rule_uuid: String,
    pub rule_type: String,
    pub crossing: i64,
    pub channel: String,
    pub webhook_uuid: Option<String>,
    pub outcome: String,
    pub attempts: i64,
    pub last_error_class: Option<String>,
    pub last_status_code: Option<u16>,
    pub created_at: String,
    pub updated_at: String,
}

/// The item's newest deliveries, at most 100.
#[derive(Debug, Clone, Deserialize)]
pub struct AppAlertDeliveryList {
    #[serde(default, deserialize_with = "null_as_empty")]
    pub deliveries: Vec<AppAlertDelivery>,
}

impl fmt::Debug for AppAlertWebhookCreated {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.debug_struct("AppAlertWebhookCreated")
            .field("webhook", &self.webhook)
            .field("signing_secret", &"<redacted>")
            .finish()
    }
}

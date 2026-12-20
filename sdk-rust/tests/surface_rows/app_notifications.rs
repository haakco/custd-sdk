//! Surface conformance rows for app notifications (`/v1/app-notifications/{slug}/...`).

use custd_sdk::{
    AppNotificationCancelRequest, AppNotificationCancelResult, AppNotificationDeliveryStatus,
    AppNotificationSendRequest, AppNotificationSendResult, AppNotificationTemplate,
    AppNotificationTemplateList, AppNotificationTemplatePreviewRequest, AppSMSProviderView,
    CreateAppNotificationTemplateRequest, RenderedAppNotificationTemplate,
    UpsertAppSMSProviderRequest,
};

use super::round_trip;
use crate::{Row, row};

pub fn rows() -> Vec<Row> {
    vec![
        row(
            "notification-api POST /v1/app-notifications/{slug}/templates",
            "/v1/app-notifications/meridian/templates",
            |c| {
                let _ = c.custd.create_app_notification_template(
                    "meridian",
                    &CreateAppNotificationTemplateRequest {
                        template_key: "k".to_owned(),
                        channel: "email".to_owned(),
                        subject_template: Some("s".to_owned()),
                        body_template: "b".to_owned(),
                        html_template: None,
                        declared_variables: vec![],
                    },
                );
            },
            round_trip::<AppNotificationTemplate>,
        ),
        row(
            "notification-api GET /v1/app-notifications/{slug}/templates",
            "/v1/app-notifications/meridian/templates",
            |c| {
                let _ = c.custd.list_app_notification_templates("meridian");
            },
            round_trip::<AppNotificationTemplateList>,
        ),
        row(
            "notification-api GET /v1/app-notifications/{slug}/templates/{templateKey}",
            "/v1/app-notifications/meridian/templates/k?version=1",
            |c| {
                let _ = c
                    .custd
                    .get_app_notification_template("meridian", "k", Some(1));
            },
            round_trip::<AppNotificationTemplate>,
        ),
        row(
            "notification-api GET /v1/app-notifications/{slug}/templates/{templateKey}/versions/{version}",
            "/v1/app-notifications/meridian/templates/k/versions/1",
            |c| {
                let _ = c
                    .custd
                    .get_app_notification_template_version("meridian", "k", 1);
            },
            round_trip::<AppNotificationTemplate>,
        ),
        row(
            "notification-api POST /v1/app-notifications/{slug}/preview",
            "/v1/app-notifications/meridian/preview",
            |c| {
                let _ = c.custd.preview_app_notification_template(
                    "meridian",
                    &AppNotificationTemplatePreviewRequest::default(),
                );
            },
            round_trip::<RenderedAppNotificationTemplate>,
        ),
        row(
            "notification-api POST /v1/app-notifications/{slug}/templates/{templateKey}/preview",
            "/v1/app-notifications/meridian/templates/k/preview",
            |c| {
                let _ = c.custd.preview_app_notification_template_by_key(
                    "meridian",
                    "k",
                    &AppNotificationTemplatePreviewRequest::default(),
                );
            },
            round_trip::<RenderedAppNotificationTemplate>,
        ),
        row(
            "notification-api GET /v1/app-notifications/{slug}/sms-provider",
            "/v1/app-notifications/meridian/sms-provider",
            |c| {
                let _ = c.custd.get_app_sms_provider("meridian");
            },
            round_trip::<AppSMSProviderView>,
        ),
        row(
            "notification-api PUT /v1/app-notifications/{slug}/sms-provider",
            "/v1/app-notifications/meridian/sms-provider",
            |c| {
                let _ = c.custd.upsert_app_sms_provider(
                    "meridian",
                    &UpsertAppSMSProviderRequest {
                        provider_slug: "bulksms".to_owned(),
                        secret_id: "s-1".to_owned(),
                        ..UpsertAppSMSProviderRequest::default()
                    },
                );
            },
            round_trip::<AppSMSProviderView>,
        ),
        row(
            "notification-api POST /v1/app-notifications/{slug}/send",
            "/v1/app-notifications/meridian/send",
            |c| {
                let _ = c.custd.send_app_notification(
                    "meridian",
                    &AppNotificationSendRequest {
                        template_key: "k".to_owned(),
                        source_key: "src-1".to_owned(),
                        ..AppNotificationSendRequest::default()
                    },
                );
            },
            round_trip::<AppNotificationSendResult>,
        ),
        row(
            "notification-api POST /v1/app-notifications/{slug}/cancel",
            "/v1/app-notifications/meridian/cancel",
            |c| {
                let _ = c.custd.cancel_app_notification(
                    "meridian",
                    &AppNotificationCancelRequest {
                        source_key: "src-1".to_owned(),
                    },
                );
            },
            round_trip::<AppNotificationCancelResult>,
        ),
        row(
            "notification-api GET /v1/app-notifications/{slug}/deliveries/{sourceKey}",
            "/v1/app-notifications/meridian/deliveries/src-1",
            |c| {
                let _ = c.custd.get_app_notification_status("meridian", "src-1");
            },
            round_trip::<AppNotificationDeliveryStatus>,
        ),
    ]
}

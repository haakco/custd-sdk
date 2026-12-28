//! The clock option every FakeCustd has: all the times it writes follow the clock it was given.

use std::sync::Arc;
use std::sync::atomic::{AtomicU64, Ordering};
use std::time::{Duration, UNIX_EPOCH};

use base64::Engine as _;
use base64::engine::general_purpose::URL_SAFE_NO_PAD;
use custd_sdk::testing::{FakeCustd, FakeTokenOptions};
use custd_sdk::{
    AppRealtimeChange, AppRealtimePublishBatch, EnqueueJobRequest, NotifyRequest,
    UpdatePreferencesRequest,
};

#[test]
fn every_time_follows_the_given_clock() {
    let now = Arc::new(AtomicU64::new(1_797_600_000)); // 2026-12-18T13:20:00Z
    let clock = Arc::clone(&now);
    let fake = FakeCustd::new()
        .with_clock(move || UNIX_EPOCH + Duration::from_secs(clock.load(Ordering::Relaxed)));
    let client = fake.client();
    let app = client.app();

    let token = fake.mint_token(&FakeTokenOptions::default());
    let payload = URL_SAFE_NO_PAD
        .decode(token.split('.').nth(1).expect("payload"))
        .expect("base64");
    let claims: serde_json::Value = serde_json::from_slice(&payload).expect("claims");
    assert_eq!(claims["iat"], 1_797_600_000);

    let job = app
        .jobs()
        .enqueue(&EnqueueJobRequest {
            job_key: "digest".to_owned(),
            target_url: "https://app.example.com/jobs/digest".to_owned(),
            ..EnqueueJobRequest::default()
        })
        .expect("enqueue");
    assert_eq!(job.created_at, "2026-12-18T13:20:00Z");
    app.realtime()
        .publish_changes(
            "demo-app",
            &AppRealtimePublishBatch {
                changes: vec![AppRealtimeChange {
                    channel: "orders".to_owned(),
                    revision: 1,
                }],
            },
        )
        .expect("publish");
    now.fetch_add(60, Ordering::Relaxed);
    let cancelled = app.jobs().cancel(&job.id).expect("cancel");
    assert_eq!(cancelled.updated_at, "2026-12-18T13:21:00Z");
    let realtime = app
        .realtime()
        .get_status("demo-app")
        .expect("realtime status");
    assert_eq!(
        realtime.last_published_at.as_deref(),
        Some("2026-12-18T13:20:00Z")
    );

    let quiet_hours = |start: &str, end: &str| {
        app.inbox()
            .update_preferences(
                "ada",
                &UpdatePreferencesRequest {
                    quiet_hours_enabled: true,
                    quiet_hours_start: Some(start.to_owned()),
                    quiet_hours_end: Some(end.to_owned()),
                    timezone: "UTC".to_owned(),
                    ..UpdatePreferencesRequest::default()
                },
            )
            .expect("preferences");
    };
    let notify = |source_key: &str| {
        app.inbox()
            .notify(&NotifyRequest {
                source_key: source_key.to_owned(),
                recipient_subject: "ada".to_owned(),
                event_key: "reminder".to_owned(),
                title: "Reminder".to_owned(),
                body: "Soon".to_owned(),
                recipient_email: Some("ada@example.com".to_owned()),
                preferred_channels: vec!["email".to_owned()],
                ..NotifyRequest::default()
            })
            .expect("notify")
    };
    quiet_hours("13:00", "14:00");
    assert_eq!(
        notify("n-1").delayed_until.as_deref(),
        Some("2026-12-18T14:00:00Z")
    );
    quiet_hours("13:00", "07:00");
    assert_eq!(
        notify("n-2").delayed_until.as_deref(),
        Some("2026-12-19T07:00:00Z")
    );
    now.fetch_add(3600, Ordering::Relaxed);
    quiet_hours("13:00", "14:00");
    assert_eq!(notify("n-3").status, "queued");
}

/// 13:20 UTC is 08:20 in New York and 22:20 in Tokyo.
#[test]
fn quiet_hours_follow_the_recipients_time_zone() {
    let now = UNIX_EPOCH + Duration::from_secs(1_797_600_000); // 2026-12-18T13:20:00Z
    let fake = FakeCustd::new().with_clock(move || now);
    let client = fake.client();
    let inbox = client.app().inbox();
    let delayed_until = |timezone: &str, start: &str, end: &str| {
        inbox
            .update_preferences(
                "ada",
                &UpdatePreferencesRequest {
                    quiet_hours_enabled: true,
                    quiet_hours_start: Some(start.to_owned()),
                    quiet_hours_end: Some(end.to_owned()),
                    timezone: timezone.to_owned(),
                    ..UpdatePreferencesRequest::default()
                },
            )
            .expect("preferences");
        inbox
            .notify(&NotifyRequest {
                source_key: format!("{timezone}-{start}"),
                recipient_subject: "ada".to_owned(),
                event_key: "reminder".to_owned(),
                title: "Reminder".to_owned(),
                body: "Soon".to_owned(),
                recipient_email: Some("ada@example.com".to_owned()),
                preferred_channels: vec!["email".to_owned()],
                ..NotifyRequest::default()
            })
            .expect("notify")
            .delayed_until
    };

    let same_day = delayed_until("America/New_York", "08:00", "09:00");
    assert_eq!(same_day.as_deref(), Some("2026-12-18T14:00:00Z"));
    let overnight = delayed_until("Asia/Tokyo", "22:00", "07:00");
    assert_eq!(overnight.as_deref(), Some("2026-12-18T22:00:00Z"));
    assert_eq!(delayed_until("America/New_York", "13:00", "14:00"), None);
    let unknown = delayed_until("Nowhere/Land", "13:00", "14:00");
    assert_eq!(unknown.as_deref(), Some("2026-12-18T14:00:00Z"));
}

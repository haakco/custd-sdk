//! Replays contract-fixtures/app-realtime.json through the app realtime server calls.

mod support;

use custd_sdk::{
    APP_REALTIME_PUBLISH_DEFAULT_TIMEOUT, AppRealtimeChange, AppRealtimeGrantRequest,
    AppRealtimePublishBatch, AppRealtimeState, CustdClient, Error,
};
use serde_json::{Value, json};
use std::net::TcpListener;
use std::sync::mpsc;
use std::thread;
use std::time::{Duration, Instant};
use support::{Answer, FakeServer, answer};

fn fixture(key: &str) -> String {
    let contents = include_str!("../../contract-fixtures/app-realtime.json");
    serde_json::from_str::<Value>(contents).unwrap()[key].to_string()
}

fn start(answers: Vec<Answer>) -> (FakeServer, CustdClient) {
    let server = FakeServer::start(answers);
    let client = CustdClient::new(&server.base_url, "app-server-token");
    (server, client)
}

fn sent(server: &FakeServer) -> (String, Value) {
    let received = server.next();
    assert_eq!(
        received.header("authorization"),
        Some("Bearer app-server-token")
    );
    let body = serde_json::from_str(&received.body).unwrap_or(Value::Null);
    (format!("{} {}", received.method, received.target), body)
}

#[test]
fn app_realtime_routes_follow_wire_contract() {
    let (server, client) = start(vec![
        answer(202, &fixture("publishResult")),
        answer(200, &fixture("grant")),
        answer(200, &fixture("statusLive")),
        answer(200, &fixture("statusIdle")),
    ]);

    let published = client
        .publish_app_realtime_changes(
            "done when",
            &AppRealtimePublishBatch {
                changes: vec![AppRealtimeChange {
                    channel: "run.42".to_owned(),
                    revision: 1,
                }],
            },
        )
        .unwrap();
    assert_eq!(published.accepted, 1);

    let grant = client
        .create_app_realtime_grant(
            "done-when",
            &AppRealtimeGrantRequest {
                channels: vec!["run.42".to_owned()],
                ttl_seconds: 300,
            },
        )
        .unwrap();
    assert_eq!(
        grant.token,
        "v1.eyJjaGFubmVscyI6WyJydW4uNDIiXX0.c2lnbmF0dXJl"
    );
    assert_eq!(grant.expires_at, "2026-12-15T18:00:00Z");

    let live = client.get_app_realtime_status("done-when").unwrap();
    assert_eq!(live.state, AppRealtimeState::Live);
    assert_eq!(
        live.last_published_at.as_deref(),
        Some("2026-12-15T17:55:00Z")
    );
    assert_eq!(live.accepted.last_hour, 120);
    assert_eq!(live.accepted.last_24_hours, 940);
    assert_eq!(live.rate_limited.last_24_hours, 2);
    assert_eq!(live.connections, 14);
    assert_eq!(live.subscriptions, 28);
    assert_eq!(live.limits.changes_per_batch, 100);
    assert_eq!(live.limits.max_grant_ttl_seconds, 900);
    assert_eq!(live.limits.max_channel_subscriptions, 1000);

    let idle = client.get_app_realtime_status("done-when").unwrap();
    assert_eq!(idle.state, AppRealtimeState::Idle);
    assert_eq!(idle.last_published_at, None);

    let expected = [
        (
            "POST /api/v1/realtime/environments/done%20when/changes",
            json!({"changes": [{"channel": "run.42", "revision": 1}]}),
        ),
        (
            "POST /api/v1/realtime/environments/done-when/grants",
            json!({"channels": ["run.42"], "ttlSeconds": 300}),
        ),
        (
            "GET /api/v1/realtime/environments/done-when/status",
            Value::Null,
        ),
        (
            "GET /api/v1/realtime/environments/done-when/status",
            Value::Null,
        ),
    ];
    for (route, body) in expected {
        assert_eq!(sent(&server), (route.to_owned(), body));
    }
}

#[test]
fn publish_app_realtime_changes_applies_short_default_timeout() {
    assert_eq!(APP_REALTIME_PUBLISH_DEFAULT_TIMEOUT, Duration::from_secs(2));

    let listener = TcpListener::bind("127.0.0.1:0").unwrap();
    let base_url = format!("http://{}", listener.local_addr().unwrap());
    let (release_tx, release_rx) = mpsc::channel::<()>();
    let stalled = thread::spawn(move || {
        let (_stream, _) = listener.accept().unwrap();
        let _ = release_rx.recv_timeout(Duration::from_secs(10));
    });

    let client = CustdClient::new(base_url, "app-server-token");
    let started = Instant::now();
    let result = client.publish_app_realtime_changes(
        "done-when",
        &AppRealtimePublishBatch {
            changes: vec![AppRealtimeChange {
                channel: "run.42".to_owned(),
                revision: 1,
            }],
        },
    );
    let elapsed = started.elapsed();
    let _ = release_tx.send(());
    stalled.join().unwrap();

    assert!(
        matches!(result, Err(Error::Transport(_))),
        "expected transport timeout error, got {result:?}"
    );
    assert!(
        elapsed < Duration::from_secs(5),
        "expected publish to time out near 2s instead of 30s, took {elapsed:?}"
    );
}

#![cfg(feature = "realtime")]

use custd_sdk::{
    AppRealtimeGrant, ChannelChange, RealtimeChannelConfig, RealtimeChannelSubscriber,
};
use futures_util::{SinkExt, StreamExt};
use serde_json::{Value, json};
use std::sync::Arc;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::time::{Duration, SystemTime, UNIX_EPOCH};
use tokio::net::TcpListener;
use tokio::sync::oneshot;
use tokio_tungstenite::accept_async;
use tokio_tungstenite::tungstenite::Message;

fn rfc3339_from_now(offset: Duration) -> String {
    let total_secs = SystemTime::now()
        .checked_add(offset)
        .unwrap()
        .duration_since(UNIX_EPOCH)
        .unwrap()
        .as_secs() as i64;
    let days = total_secs.div_euclid(86_400);
    let secs_of_day = total_secs.rem_euclid(86_400);
    let (year, month, day) = civil_from_days(days);
    let hour = secs_of_day / 3600;
    let minute = (secs_of_day % 3600) / 60;
    let second = secs_of_day % 60;
    format!("{year:04}-{month:02}-{day:02}T{hour:02}:{minute:02}:{second:02}Z")
}

fn civil_from_days(days_since_epoch: i64) -> (i64, u32, u32) {
    let z = days_since_epoch + 719_468;
    let era = if z >= 0 { z } else { z - 146_096 } / 146_097;
    let doe = (z - era * 146_097) as u64;
    let yoe = (doe - doe / 1460 + doe / 36524 - doe / 146_096) / 365;
    let y = (yoe as i64) + era * 400;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = doy - (153 * mp + 2) / 5 + 1;
    let m = if mp < 10 { mp + 3 } else { mp - 9 };
    let year = y + i64::from(m <= 2);
    (year, m as u32, d as u32)
}

async fn read_json<S>(ws: &mut S) -> Value
where
    S: StreamExt<Item = Result<Message, tokio_tungstenite::tungstenite::Error>> + Unpin,
{
    loop {
        match ws
            .next()
            .await
            .expect("socket closed unexpectedly")
            .unwrap()
        {
            Message::Text(text) => return serde_json::from_str(&text).unwrap(),
            Message::Ping(_) | Message::Pong(_) => continue,
            other => panic!("unexpected ws message: {other:?}"),
        }
    }
}

async fn send_json<S>(ws: &mut S, value: Value)
where
    S: SinkExt<Message> + Unpin,
    <S as futures_util::Sink<Message>>::Error: std::fmt::Debug,
{
    ws.send(Message::Text(value.to_string().into()))
        .await
        .unwrap();
}

#[tokio::test]
async fn subscribes_receives_changes_renews_before_expiry_and_shuts_down_cleanly() {
    let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let addr = listener.local_addr().unwrap();
    let (done_tx, done_rx) = oneshot::channel::<()>();

    let server = tokio::spawn(async move {
        let (stream, _) = listener.accept().await.unwrap();
        let mut ws = accept_async(stream).await.unwrap();

        let hello = read_json(&mut ws).await;
        assert_eq!(
            hello,
            json!({"type": "hello", "mode": "app", "grant": "v1.g1"})
        );
        send_json(
            &mut ws,
            json!({"type": "ready", "mode": "app", "heartbeatSeconds": 25}),
        )
        .await;

        let sub = read_json(&mut ws).await;
        assert_eq!(
            sub,
            json!({"type": "subscribe", "subscription": "s1", "channel": "run.42", "grant": "v1.g1"})
        );
        send_json(
            &mut ws,
            json!({"type": "subscribed", "subscription": "s1", "revision": 5}),
        )
        .await;
        send_json(
            &mut ws,
            json!({"type": "channel.changed", "subscription": "s1", "channel": "run.42", "revision": 6}),
        )
        .await;

        // Wait for automatic renew at ~80% of 2s TTL (~1.6s).
        let renew = tokio::time::timeout(Duration::from_secs(5), read_json(&mut ws))
            .await
            .expect("expected renew frame before expiry");
        assert_eq!(
            renew,
            json!({"type": "renew", "subscription": "s1", "grant": "v1.g2"})
        );
        let _ = done_tx.send(());

        // Expect unsubscribe + close(1000) on shutdown.
        let unsub = tokio::time::timeout(Duration::from_secs(3), read_json(&mut ws))
            .await
            .expect("expected unsubscribe on close");
        assert_eq!(unsub, json!({"type": "unsubscribe", "subscription": "s1"}));
        let close_msg = tokio::time::timeout(Duration::from_secs(3), ws.next())
            .await
            .expect("expected close frame")
            .unwrap()
            .unwrap();
        assert!(matches!(close_msg, Message::Close(_)));
    });

    let grant_calls = Arc::new(AtomicUsize::new(0));
    let grant_calls_clone = Arc::clone(&grant_calls);

    let mut cfg = RealtimeChannelConfig::new(format!("ws://{addr}/api/v1/realtime"), "run.42");
    cfg.min_retry_ms = 20;
    cfg.max_retry_ms = 100;
    cfg.renew_fraction = 0.25;

    let mut subscriber = RealtimeChannelSubscriber::spawn(cfg, move || {
        let count = grant_calls_clone.fetch_add(1, Ordering::SeqCst) + 1;
        async move {
            let ttl = if count == 1 {
                Duration::from_secs(2)
            } else {
                Duration::from_secs(300)
            };
            Ok::<_, &'static str>(AppRealtimeGrant {
                token: format!("v1.g{count}"),
                expires_at: rfc3339_from_now(ttl),
            })
        }
    });

    let first = tokio::time::timeout(Duration::from_secs(3), subscriber.recv())
        .await
        .unwrap()
        .unwrap();
    assert_eq!(
        first,
        ChannelChange {
            channel: "run.42".to_owned(),
            revision: Some(5),
        }
    );

    let second = tokio::time::timeout(Duration::from_secs(3), subscriber.recv())
        .await
        .unwrap()
        .unwrap();
    assert_eq!(
        second,
        ChannelChange {
            channel: "run.42".to_owned(),
            revision: Some(6),
        }
    );

    // Wait for renew frame to be observed by the mock server.
    tokio::time::timeout(Duration::from_secs(5), done_rx)
        .await
        .unwrap()
        .unwrap();
    assert_eq!(grant_calls.load(Ordering::SeqCst), 2);

    subscriber.close().await;
    server.await.unwrap();
}

#[tokio::test]
async fn recovers_from_grant_expired_and_reconnects_after_drop() {
    let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let addr = listener.local_addr().unwrap();

    let server = tokio::spawn(async move {
        // Connection 1: subscribe -> refuse grant_expired -> resubscribe -> drop socket.
        let (stream1, _) = listener.accept().await.unwrap();
        let mut ws1 = accept_async(stream1).await.unwrap();
        let hello1 = read_json(&mut ws1).await;
        assert_eq!(hello1["grant"], "v1.g1");
        send_json(&mut ws1, json!({"type": "ready", "mode": "app"})).await;
        let sub1 = read_json(&mut ws1).await;
        assert_eq!(sub1["grant"], "v1.g1");
        send_json(
            &mut ws1,
            json!({"type": "subscribed", "subscription": "s1", "revision": 1}),
        )
        .await;

        // Force grant_expired -> expect fresh subscribe with v1.g2 on the SAME socket.
        send_json(
            &mut ws1,
            json!({"type": "refused", "subscription": "s1", "code": "grant_expired"}),
        )
        .await;
        let sub2 = read_json(&mut ws1).await;
        assert_eq!(
            sub2,
            json!({"type": "subscribe", "subscription": "s1", "channel": "run.7", "grant": "v1.g2"})
        );
        send_json(
            &mut ws1,
            json!({"type": "subscribed", "subscription": "s1", "revision": 2}),
        )
        .await;

        // Abruptly drop connection 1 without close frame.
        drop(ws1);

        // Connection 2: client reconnects and resubscribes, receives revision 3.
        let (stream2, _) = tokio::time::timeout(Duration::from_secs(3), listener.accept())
            .await
            .expect("expected reconnect")
            .unwrap();
        let mut ws2 = accept_async(stream2).await.unwrap();
        let _hello2 = read_json(&mut ws2).await;
        send_json(&mut ws2, json!({"type": "ready", "mode": "app"})).await;
        let _sub3 = read_json(&mut ws2).await;
        send_json(
            &mut ws2,
            json!({"type": "subscribed", "subscription": "s1", "revision": 3}),
        )
        .await;
        // Keep socket alive briefly until subscriber closes.
        let _ = tokio::time::timeout(Duration::from_secs(2), ws2.next()).await;
    });

    let grant_calls = Arc::new(AtomicUsize::new(0));
    let grant_calls_clone = Arc::clone(&grant_calls);

    let mut cfg = RealtimeChannelConfig::new(format!("ws://{addr}/api/v1/realtime"), "run.7");
    cfg.min_retry_ms = 20;
    cfg.max_retry_ms = 80;

    let mut subscriber = RealtimeChannelSubscriber::spawn(cfg, move || {
        let count = grant_calls_clone.fetch_add(1, Ordering::SeqCst) + 1;
        async move {
            Ok::<_, &'static str>(AppRealtimeGrant {
                token: format!("v1.g{count}"),
                expires_at: rfc3339_from_now(Duration::from_secs(300)),
            })
        }
    });

    for want_rev in [1, 2, 3] {
        let change = tokio::time::timeout(Duration::from_secs(5), subscriber.recv())
            .await
            .expect("timed out waiting for change")
            .unwrap();
        assert_eq!(
            change,
            ChannelChange {
                channel: "run.7".to_owned(),
                revision: Some(want_rev),
            }
        );
    }

    subscriber.close().await;
    server.await.unwrap();
}

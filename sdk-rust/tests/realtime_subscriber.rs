#![cfg(feature = "realtime")]

use custd_sdk::{
    AppRealtimeGrant, ChannelChange, RealtimeChannelConfig, RealtimeChannelState,
    RealtimeChannelSubscriber,
};
use futures_util::{SinkExt, StreamExt};
use serde_json::{Value, json};
use std::sync::Arc;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::time::{Duration, SystemTime, UNIX_EPOCH};
use tokio::net::{TcpListener, TcpStream};
use tokio::sync::oneshot;
use tokio_tungstenite::tungstenite::Message;
use tokio_tungstenite::tungstenite::protocol::CloseFrame;
use tokio_tungstenite::tungstenite::protocol::frame::coding::CloseCode;
use tokio_tungstenite::{WebSocketStream, accept_async};

fn rfc3339_offset_secs(offset_secs: i64) -> String {
    let now_secs = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap()
        .as_secs() as i64;
    let total_secs = now_secs + offset_secs;
    let days = total_secs.div_euclid(86_400);
    let secs_of_day = total_secs.rem_euclid(86_400);
    let (year, month, day) = civil_from_days(days);
    let hour = secs_of_day / 3600;
    let minute = (secs_of_day % 3600) / 60;
    let second = secs_of_day % 60;
    format!("{year:04}-{month:02}-{day:02}T{hour:02}:{minute:02}:{second:02}Z")
}

fn rfc3339_from_now(offset: Duration) -> String {
    rfc3339_offset_secs(offset.as_secs() as i64)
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

        // Wait for automatic renew at ~80% of 2s TTL.
        let renew = tokio::time::timeout(Duration::from_secs(5), read_json(&mut ws))
            .await
            .expect("expected renew frame before expiry");
        assert_eq!(renew, json!({"type": "renew", "grant": "v1.g2"}));
        assert!(renew.get("subscription").is_none());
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

#[tokio::test]
async fn close_1008_clears_cached_grant_retries_with_fresh_grant_and_recovers() {
    let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let addr = listener.local_addr().unwrap();

    let server = tokio::spawn(async move {
        // Conn 1: refuse hello with 1008 -> client must clear cached grant and retry.
        let (stream1, _) = listener.accept().await.unwrap();
        let mut ws1 = accept_async(stream1).await.unwrap();
        let hello1 = read_json(&mut ws1).await;
        assert_eq!(hello1["grant"], "v1.g1");
        ws1.send(Message::Close(Some(CloseFrame {
            code: CloseCode::Policy,
            reason: "refused".into(),
        })))
        .await
        .unwrap();
        drop(ws1);

        // Conn 2: must carry a fresh grant v1.g2, succeed, and reset refused counter on ready.
        let (stream2, _) = tokio::time::timeout(Duration::from_secs(3), listener.accept())
            .await
            .expect("expected reconnect after 1008")
            .unwrap();
        let mut ws2 = accept_async(stream2).await.unwrap();
        let hello2 = read_json(&mut ws2).await;
        assert_eq!(hello2["grant"], "v1.g2");
        send_json(&mut ws2, json!({"type": "ready", "mode": "app"})).await;
        let sub2 = read_json(&mut ws2).await;
        assert_eq!(sub2["grant"], "v1.g2");
        send_json(
            &mut ws2,
            json!({"type": "subscribed", "subscription": "s1", "revision": 10}),
        )
        .await;
        let _ = tokio::time::timeout(Duration::from_secs(2), ws2.next()).await;
    });

    let grant_calls = Arc::new(AtomicUsize::new(0));
    let grant_calls_clone = Arc::clone(&grant_calls);

    let mut cfg = RealtimeChannelConfig::new(format!("ws://{addr}/api/v1/realtime"), "run.1008");
    cfg.min_retry_ms = 20;
    cfg.max_retry_ms = 50;

    let mut subscriber = RealtimeChannelSubscriber::spawn(cfg, move || {
        let count = grant_calls_clone.fetch_add(1, Ordering::SeqCst) + 1;
        async move {
            Ok::<_, &'static str>(AppRealtimeGrant {
                token: format!("v1.g{count}"),
                expires_at: rfc3339_from_now(Duration::from_secs(300)),
            })
        }
    });

    let change = tokio::time::timeout(Duration::from_secs(5), subscriber.recv())
        .await
        .expect("timed out waiting for recovery after 1008")
        .expect("subscriber should not permanently abort on first 1008");
    assert_eq!(
        change,
        ChannelChange {
            channel: "run.1008".to_owned(),
            revision: Some(10),
        }
    );
    assert_eq!(grant_calls.load(Ordering::SeqCst), 2);

    subscriber.close().await;
    server.await.unwrap();
}

#[tokio::test]
async fn close_1008_retries_slowly_after_the_quick_retries_and_recovers() {
    let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let url = format!("ws://{}/api/v1/realtime", listener.local_addr().unwrap());
    let mut subscriber = spawn_with_counted_grants(url, "run.refuse");

    // The first attempt and 3 quick retries. Each is accepted, then closed on subscribe, so
    // `ready` alone must not start the quick retries again.
    for expected_grant in 1..=4 {
        let mut ws = accept_ready(&listener).await;
        let subscribe = read_json(&mut ws).await;
        assert_eq!(subscribe["grant"], format!("v1.g{expected_grant}"));
        ws.send(Message::Close(Some(CloseFrame {
            code: CloseCode::Policy,
            reason: "still refused".into(),
        })))
        .await
        .unwrap();
    }
    let extra = tokio::time::timeout(Duration::from_millis(300), listener.accept()).await;
    assert!(extra.is_err(), "the next try must wait minutes");

    // The longest wait passes: the subscriber tries again and goes live by itself.
    tokio::time::pause();
    tokio::time::advance(Duration::from_secs(5 * 60 + 1)).await;
    tokio::time::resume();
    let mut ws = accept_ready(&listener).await;
    let _subscribe = read_json(&mut ws).await;
    send_json(
        &mut ws,
        json!({"type": "subscribed", "subscription": "s1", "revision": 9}),
    )
    .await;
    let change = tokio::time::timeout(Duration::from_secs(5), subscriber.recv())
        .await
        .unwrap()
        .expect("the subscriber must not stop");
    assert_eq!(change.revision, Some(9));
    subscriber.close().await;
}

#[tokio::test]
async fn repeated_grant_expired_keeps_growing_the_wait() {
    let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let url = format!("ws://{}/api/v1/realtime", listener.local_addr().unwrap());
    let subscriber = spawn_with_counted_grants(url, "run.expired");
    let mut ws = accept_ready(&listener).await;

    // The first refusal is retried at once, the later ones after 1, 2, 4, 8 and 16 seconds.
    let _subscribe = read_json(&mut ws).await;
    let mut waits = Vec::new();
    for _ in 0..6 {
        send_json(
            &mut ws,
            json!({"type": "refused", "subscription": "s1", "code": "grant_expired"}),
        )
        .await;
        waits.push(seconds_until_next_frame(&mut ws).await);
    }
    assert_eq!(waits, [0, 1, 2, 4, 8, 16]);
    subscriber.close().await;
}

/// Accepts one connection and answers its hello with `ready`.
async fn accept_ready(listener: &TcpListener) -> WebSocketStream<TcpStream> {
    let (stream, _) = tokio::time::timeout(Duration::from_secs(5), listener.accept())
        .await
        .expect("expected a connection")
        .unwrap();
    let mut ws = accept_async(stream).await.unwrap();
    let hello = read_json(&mut ws).await;
    assert_eq!(hello["type"], "hello");
    send_json(&mut ws, json!({"type": "ready", "mode": "app"})).await;
    ws
}

/// Moves the clock on one second at a time until the client sends a frame; returns the seconds.
async fn seconds_until_next_frame(ws: &mut WebSocketStream<TcpStream>) -> u32 {
    for seconds in 0..60 {
        let frame = tokio::time::timeout(Duration::from_millis(300), read_json(ws)).await;
        if frame.is_ok() {
            return seconds;
        }
        tokio::time::pause();
        tokio::time::advance(Duration::from_millis(700)).await;
        tokio::time::resume();
    }
    panic!("the client sent nothing for a minute");
}

/// A subscriber with quick retries whose grants are `v1.g1`, `v1.g2` and so on.
fn spawn_with_counted_grants(url: String, channel: &str) -> RealtimeChannelSubscriber {
    let mut cfg = RealtimeChannelConfig::new(url, channel);
    cfg.min_retry_ms = 10;
    cfg.max_retry_ms = 30_000;
    let calls = AtomicUsize::new(0);
    RealtimeChannelSubscriber::spawn(cfg, move || {
        let count = calls.fetch_add(1, Ordering::SeqCst) + 1;
        async move {
            Ok::<_, &'static str>(AppRealtimeGrant {
                token: format!("v1.g{count}"),
                expires_at: rfc3339_from_now(Duration::from_secs(3600)),
            })
        }
    })
}

#[tokio::test]
async fn close_4001_and_1013_recover_and_resubscribe_cleanly() {
    let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let addr = listener.local_addr().unwrap();

    let server = tokio::spawn(async move {
        // Conn 1: subscribed -> close with 4001 (expired) -> must clear cached grant.
        let (stream1, _) = listener.accept().await.unwrap();
        let mut ws1 = accept_async(stream1).await.unwrap();
        let hello1 = read_json(&mut ws1).await;
        assert_eq!(hello1["grant"], "v1.g1");
        send_json(&mut ws1, json!({"type": "ready", "mode": "app"})).await;
        let _sub1 = read_json(&mut ws1).await;
        send_json(
            &mut ws1,
            json!({"type": "subscribed", "subscription": "s1", "revision": 1}),
        )
        .await;
        ws1.send(Message::Close(Some(CloseFrame {
            code: CloseCode::from(4001),
            reason: "grant expired".into(),
        })))
        .await
        .unwrap();
        drop(ws1);

        // Conn 2: fresh grant v1.g2 -> subscribed -> close with 1013 (try again later).
        let (stream2, _) = tokio::time::timeout(Duration::from_secs(3), listener.accept())
            .await
            .expect("expected reconnect after 4001")
            .unwrap();
        let mut ws2 = accept_async(stream2).await.unwrap();
        let hello2 = read_json(&mut ws2).await;
        assert_eq!(hello2["grant"], "v1.g2");
        send_json(&mut ws2, json!({"type": "ready", "mode": "app"})).await;
        let _sub2 = read_json(&mut ws2).await;
        send_json(
            &mut ws2,
            json!({"type": "subscribed", "subscription": "s1", "revision": 2}),
        )
        .await;
        ws2.send(Message::Close(Some(CloseFrame {
            code: CloseCode::from(1013),
            reason: "try again later".into(),
        })))
        .await
        .unwrap();
        drop(ws2);

        // Conn 3: recovers cleanly after 1013.
        let (stream3, _) = tokio::time::timeout(Duration::from_secs(3), listener.accept())
            .await
            .expect("expected reconnect after 1013")
            .unwrap();
        let mut ws3 = accept_async(stream3).await.unwrap();
        let _hello3 = read_json(&mut ws3).await;
        send_json(&mut ws3, json!({"type": "ready", "mode": "app"})).await;
        let _sub3 = read_json(&mut ws3).await;
        send_json(
            &mut ws3,
            json!({"type": "subscribed", "subscription": "s1", "revision": 3}),
        )
        .await;
        let _ = tokio::time::timeout(Duration::from_secs(2), ws3.next()).await;
    });

    let grant_calls = Arc::new(AtomicUsize::new(0));
    let grant_calls_clone = Arc::clone(&grant_calls);

    let mut cfg = RealtimeChannelConfig::new(format!("ws://{addr}/api/v1/realtime"), "run.codes");
    cfg.min_retry_ms = 20;
    cfg.max_retry_ms = 60;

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
                channel: "run.codes".to_owned(),
                revision: Some(want_rev),
            }
        );
    }

    subscriber.close().await;
    server.await.unwrap();
}

#[tokio::test]
async fn failing_get_grant_retries_with_backoff_and_recovers() {
    let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let addr = listener.local_addr().unwrap();

    let server = tokio::spawn(async move {
        let (stream, _) = tokio::time::timeout(Duration::from_secs(3), listener.accept())
            .await
            .expect("expected connect once get_grant succeeds")
            .unwrap();
        let mut ws = accept_async(stream).await.unwrap();
        let hello = read_json(&mut ws).await;
        assert_eq!(hello["grant"], "v1.g3");
        send_json(&mut ws, json!({"type": "ready", "mode": "app"})).await;
        let sub = read_json(&mut ws).await;
        assert_eq!(sub["grant"], "v1.g3");
        send_json(
            &mut ws,
            json!({"type": "subscribed", "subscription": "s1", "revision": 11}),
        )
        .await;
        let _ = tokio::time::timeout(Duration::from_secs(2), ws.next()).await;
    });

    let grant_calls = Arc::new(AtomicUsize::new(0));
    let grant_calls_clone = Arc::clone(&grant_calls);

    let mut cfg = RealtimeChannelConfig::new(format!("ws://{addr}/api/v1/realtime"), "run.retry");
    cfg.min_retry_ms = 20;
    cfg.max_retry_ms = 60;

    let mut subscriber = RealtimeChannelSubscriber::spawn(cfg, move || {
        let count = grant_calls_clone.fetch_add(1, Ordering::SeqCst) + 1;
        async move {
            if count < 3 {
                return Err("transient grant backend failure");
            }
            Ok(AppRealtimeGrant {
                token: format!("v1.g{count}"),
                expires_at: rfc3339_from_now(Duration::from_secs(300)),
            })
        }
    });

    let change = tokio::time::timeout(Duration::from_secs(5), subscriber.recv())
        .await
        .expect("timed out waiting for recovery after get_grant failures")
        .unwrap();
    assert_eq!(
        change,
        ChannelChange {
            channel: "run.retry".to_owned(),
            revision: Some(11),
        }
    );
    assert_eq!(grant_calls.load(Ordering::SeqCst), 3);

    subscriber.close().await;
    server.await.unwrap();
}

#[tokio::test]
async fn grant_refused_frame_backs_off_retries_and_recovers() {
    let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let addr = listener.local_addr().unwrap();

    let server = tokio::spawn(async move {
        let (stream, _) = listener.accept().await.unwrap();
        let mut ws = accept_async(stream).await.unwrap();
        let hello = read_json(&mut ws).await;
        assert_eq!(hello["grant"], "v1.g1");
        send_json(&mut ws, json!({"type": "ready", "mode": "app"})).await;
        let sub1 = read_json(&mut ws).await;
        assert_eq!(sub1["grant"], "v1.g1");

        // Refuse with grant_refused -> client must back off, fetch fresh grant v1.g2, and retry.
        send_json(
            &mut ws,
            json!({"type": "refused", "subscription": "s1", "code": "grant_refused"}),
        )
        .await;
        let sub2 = tokio::time::timeout(Duration::from_secs(3), read_json(&mut ws))
            .await
            .expect("expected subscribe retry on same socket after grant_refused");
        assert_eq!(
            sub2,
            json!({"type": "subscribe", "subscription": "s1", "channel": "run.refused", "grant": "v1.g2"})
        );
        send_json(
            &mut ws,
            json!({"type": "subscribed", "subscription": "s1", "revision": 7}),
        )
        .await;
        send_json(
            &mut ws,
            json!({"type": "channel.changed", "subscription": "s1", "channel": "run.refused", "revision": 8}),
        )
        .await;
        let _ = tokio::time::timeout(Duration::from_secs(2), ws.next()).await;
    });

    let grant_calls = Arc::new(AtomicUsize::new(0));
    let grant_calls_clone = Arc::clone(&grant_calls);

    let mut cfg = RealtimeChannelConfig::new(format!("ws://{addr}/api/v1/realtime"), "run.refused");
    cfg.min_retry_ms = 30;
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

    for want_rev in [7, 8] {
        let change = tokio::time::timeout(Duration::from_secs(5), subscriber.recv())
            .await
            .expect("timed out waiting for change after grant_refused")
            .unwrap();
        assert_eq!(
            change,
            ChannelChange {
                channel: "run.refused".to_owned(),
                revision: Some(want_rev),
            }
        );
    }
    assert_eq!(grant_calls.load(Ordering::SeqCst), 2);

    subscriber.close().await;
    server.await.unwrap();
}

#[tokio::test]
async fn expired_and_repeated_grant_expired_enforce_spin_backoff() {
    let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let addr = listener.local_addr().unwrap();

    let server = tokio::spawn(async move {
        let (stream, _) = listener.accept().await.unwrap();
        let mut ws = accept_async(stream).await.unwrap();
        let _hello = read_json(&mut ws).await;
        send_json(&mut ws, json!({"type": "ready", "mode": "app"})).await;
        let _sub1 = read_json(&mut ws).await;
        send_json(
            &mut ws,
            json!({"type": "subscribed", "subscription": "s1", "revision": 1}),
        )
        .await;

        // Grant is already expired (clock skew), so renew must wait >= 1s instead of spinning.
        let before_renew = tokio::time::Instant::now();
        let renew = tokio::time::timeout(Duration::from_secs(3), read_json(&mut ws))
            .await
            .expect("expected renew after spin backoff");
        assert!(
            before_renew.elapsed() >= Duration::from_millis(900),
            "expected >= 1s backoff on zero-remaining grant, got {:?}",
            before_renew.elapsed()
        );
        assert_eq!(renew["type"], "renew");

        // Now send two back-to-back grant_expired frames: the second must enforce >= 1s backoff.
        send_json(
            &mut ws,
            json!({"type": "refused", "subscription": "s1", "code": "grant_expired"}),
        )
        .await;
        let _sub2 = tokio::time::timeout(Duration::from_secs(2), read_json(&mut ws))
            .await
            .expect("expected immediate first grant_expired resubscribe");

        let before_repeat = tokio::time::Instant::now();
        send_json(
            &mut ws,
            json!({"type": "refused", "subscription": "s1", "code": "grant_expired"}),
        )
        .await;
        let _sub3 = tokio::time::timeout(Duration::from_secs(3), read_json(&mut ws))
            .await
            .expect("expected second grant_expired resubscribe after backoff");
        assert!(
            before_repeat.elapsed() >= Duration::from_millis(900),
            "expected >= 1s backoff on repeated grant_expired, got {:?}",
            before_repeat.elapsed()
        );
        send_json(
            &mut ws,
            json!({"type": "subscribed", "subscription": "s1", "revision": 2}),
        )
        .await;
        let _ = tokio::time::timeout(Duration::from_secs(2), ws.next()).await;
    });

    let grant_calls = Arc::new(AtomicUsize::new(0));
    let grant_calls_clone = Arc::clone(&grant_calls);

    let mut cfg = RealtimeChannelConfig::new(format!("ws://{addr}/api/v1/realtime"), "run.skew");
    cfg.min_retry_ms = 20;
    cfg.max_retry_ms = 2000;

    let mut subscriber = RealtimeChannelSubscriber::spawn(cfg, move || {
        let count = grant_calls_clone.fetch_add(1, Ordering::SeqCst) + 1;
        async move {
            // First grant is already expired (clock skew); later grants are valid.
            let expires_at = if count == 1 {
                rfc3339_offset_secs(-60)
            } else {
                rfc3339_from_now(Duration::from_secs(300))
            };
            Ok::<_, &'static str>(AppRealtimeGrant {
                token: format!("v1.g{count}"),
                expires_at,
            })
        }
    });

    for want_rev in [1, 2] {
        let change = tokio::time::timeout(Duration::from_secs(6), subscriber.recv())
            .await
            .expect("timed out waiting for change")
            .unwrap();
        assert_eq!(
            change,
            ChannelChange {
                channel: "run.skew".to_owned(),
                revision: Some(want_rev),
            }
        );
    }

    subscriber.close().await;
    server.await.unwrap();
}

/// Lets the client settle, then moves its clock on.
async fn skip(duration: Duration) {
    tokio::time::sleep(Duration::from_millis(300)).await;
    tokio::time::pause();
    tokio::time::advance(duration).await;
    tokio::time::resume();
}

/// Accepts one connection up to a live subscription at `revision`; returns the subscribe frame.
async fn accept_live(listener: &TcpListener, revision: i64) -> (WebSocketStream<TcpStream>, Value) {
    let mut ws = accept_ready(listener).await;
    let subscribe = read_json(&mut ws).await;
    send_json(
        &mut ws,
        json!({"type": "subscribed", "subscription": "s1", "revision": revision}),
    )
    .await;
    (ws, subscribe)
}

#[tokio::test]
async fn unread_changes_block_neither_pings_nor_close_and_the_newest_is_kept() {
    let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let url = format!("ws://{}/api/v1/realtime", listener.local_addr().unwrap());
    let mut subscriber = spawn_with_counted_grants(url, "run.busy");
    let (mut ws, _) = accept_live(&listener, 1).await;
    for revision in 2..=200 {
        send_json(
            &mut ws,
            json!({"type": "channel.changed", "subscription": "s1", "channel": "run.busy", "revision": revision}),
        )
        .await;
    }
    ws.send(Message::Ping("still there".into())).await.unwrap();
    let answer = tokio::time::timeout(Duration::from_secs(2), ws.next()).await;
    assert!(
        matches!(answer, Ok(Some(Ok(Message::Pong(_))))),
        "unread changes stopped the subscriber: {answer:?}"
    );

    let mut newest = None;
    while newest != Some(200) {
        let change = tokio::time::timeout(Duration::from_secs(2), subscriber.recv()).await;
        newest = change
            .expect("the newest change was lost")
            .unwrap()
            .revision;
    }

    for revision in 201..=400 {
        send_json(
            &mut ws,
            json!({"type": "channel.changed", "subscription": "s1", "channel": "run.busy", "revision": revision}),
        )
        .await;
    }
    tokio::time::sleep(Duration::from_millis(200)).await;
    tokio::time::timeout(Duration::from_secs(3), subscriber.close())
        .await
        .expect("close must not wait for unread changes");
}

#[tokio::test]
async fn a_connection_that_goes_silent_is_replaced() {
    let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let url = format!("ws://{}/api/v1/realtime", listener.local_addr().unwrap());
    let subscriber = spawn_with_counted_grants(url, "run.silent");
    let accept = || tokio::time::timeout(Duration::from_secs(3), listener.accept());

    // The server accepts the connection and never answers the upgrade.
    let _no_upgrade = accept().await.unwrap().unwrap();
    skip(Duration::from_secs(16)).await;

    // The server never sends `ready`.
    let (stream, _) = accept().await.expect("no upgrade: no new try").unwrap();
    let mut no_ready = accept_async(stream).await.unwrap();
    read_json(&mut no_ready).await;
    skip(Duration::from_secs(16)).await;

    // The server goes away after `subscribed`; it announces a heartbeat every 25 seconds.
    let (mut ws, _) = accept_live(&listener, 1).await;
    skip(Duration::from_secs(50)).await;
    ws.send(Message::Ping("heartbeat".into())).await.unwrap();
    skip(Duration::from_secs(50)).await;
    assert!(
        tokio::time::timeout(Duration::from_millis(300), listener.accept())
            .await
            .is_err(),
        "a connection with heartbeats must stay"
    );
    skip(Duration::from_secs(20)).await;
    accept_live(&listener, 2).await;
    subscriber.close().await;
}

#[tokio::test]
async fn a_grant_request_that_never_answers_is_tried_again() {
    let calls = Arc::new(AtomicUsize::new(0));
    let counted = Arc::clone(&calls);
    let config = RealtimeChannelConfig::new("ws://127.0.0.1:9/api/v1/realtime", "run.hung");
    let subscriber = RealtimeChannelSubscriber::spawn(config, move || {
        counted.fetch_add(1, Ordering::SeqCst);
        std::future::pending::<Result<AppRealtimeGrant, String>>()
    });
    skip(Duration::from_secs(16)).await;
    skip(Duration::from_secs(2)).await;
    tokio::time::sleep(Duration::from_millis(300)).await;
    assert_eq!(calls.load(Ordering::SeqCst), 2);
    subscriber.close().await;
}

#[tokio::test]
async fn subscription_limit_keeps_the_grant_and_waits_minutes() {
    let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let url = format!("ws://{}/api/v1/realtime", listener.local_addr().unwrap());
    let subscriber = spawn_with_counted_grants(url, "run.limit");
    let mut ws = accept_ready(&listener).await;
    read_json(&mut ws).await;
    send_json(
        &mut ws,
        json!({"type": "refused", "subscription": "s1", "code": "subscription_limit"}),
    )
    .await;
    assert_eq!(read_json(&mut ws).await["type"], "unsubscribe");
    skip(Duration::from_secs(110)).await;
    let early = tokio::time::timeout(Duration::from_millis(300), listener.accept()).await;
    assert!(early.is_err(), "the next try must wait minutes");

    skip(Duration::from_secs(200)).await;
    let (_ws, subscribe) = accept_live(&listener, 1).await;
    assert_eq!(subscribe["grant"], "v1.g1", "the grant is still good");
    subscriber.close().await;
}

#[tokio::test]
async fn state_follows_the_connection_without_reading_changes() {
    let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let url = format!("ws://{}/api/v1/realtime", listener.local_addr().unwrap());
    let subscriber = spawn_with_counted_grants(url, "run.state");
    let mut states = subscriber.state_changes();
    assert_eq!(subscriber.state(), RealtimeChannelState::Connecting);

    let (mut ws, _) = accept_live(&listener, 1).await;
    wait_for_state(&mut states, RealtimeChannelState::Live).await;
    send_json(
        &mut ws,
        json!({"type": "refused", "subscription": "s1", "code": "grant_refused"}),
    )
    .await;
    wait_for_state(&mut states, RealtimeChannelState::Down).await;
    read_json(&mut ws).await;
    send_json(&mut ws, json!({"type": "subscribed", "subscription": "s1"})).await;
    wait_for_state(&mut states, RealtimeChannelState::Live).await;

    drop(ws);
    wait_for_state(&mut states, RealtimeChannelState::Down).await;
    let (_ws, _) = accept_live(&listener, 2).await;
    wait_for_state(&mut states, RealtimeChannelState::Live).await;
    assert_eq!(subscriber.state(), RealtimeChannelState::Live);

    subscriber.close().await;
    assert_eq!(*states.borrow(), RealtimeChannelState::Down);
}

async fn wait_for_state(
    states: &mut tokio::sync::watch::Receiver<RealtimeChannelState>,
    want: RealtimeChannelState,
) {
    tokio::time::timeout(
        Duration::from_secs(3),
        states.wait_for(|state| *state == want),
    )
    .await
    .unwrap_or_else(|_| panic!("never {want:?}"))
    .unwrap();
}

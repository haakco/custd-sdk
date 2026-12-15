//! Async WebSocket subscriber for Custd app realtime channels (gated behind the `realtime` feature).
//!
//! Connects with a listen-only grant (`{"type":"hello","mode":"app","grant":"..."}`), subscribes to
//! a named channel, renews the grant automatically at ~80% of its lifetime, recovers from
//! `grant_expired`, and reconnects with full-jittered exponential backoff.

use crate::Result;
use crate::app_realtime::AppRealtimeGrant;
use crate::error::Error;
use futures_util::{SinkExt, StreamExt};
use ring::rand::{SecureRandom, SystemRandom};
use serde::{Deserialize, Serialize};
use std::future::Future;
use std::time::{Duration, SystemTime, UNIX_EPOCH};
use tokio::sync::{mpsc, oneshot};
use tokio_tungstenite::connect_async;
use tokio_tungstenite::tungstenite::Message;
use tokio_tungstenite::tungstenite::protocol::CloseFrame;
use tokio_tungstenite::tungstenite::protocol::frame::coding::CloseCode;
use url::Url;

/// Path of Custd's realtime WebSocket endpoint on an API origin.
pub const APP_REALTIME_PATH: &str = "/api/v1/realtime";

const SUBSCRIPTION_ID: &str = "s1";
const CLOSE_REFUSED: u16 = 1008;
const GRANT_REUSE_MARGIN: Duration = Duration::from_secs(1);

/// Derives the `ws://` or `wss://` realtime WebSocket URL from a Custd API base URL.
pub fn app_realtime_url(api_base_url: &str) -> Result<String> {
    let trimmed = api_base_url.trim_end_matches('/');
    let mut parsed = Url::parse(&format!("{trimmed}{APP_REALTIME_PATH}"))
        .map_err(|err| Error::InvalidInput(format!("invalid api base url: {err}")))?;
    let scheme = match parsed.scheme() {
        "http" | "ws" => "ws",
        "https" | "wss" => "wss",
        other => {
            return Err(Error::InvalidInput(format!(
                "unsupported scheme for realtime url: {other}"
            )));
        }
    };
    parsed
        .set_scheme(scheme)
        .map_err(|()| Error::InvalidInput("cannot set websocket scheme".to_owned()))?;
    Ok(parsed.into())
}

/// One change notification delivered on a watched channel (`subscribed` or `channel.changed`).
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ChannelChange {
    pub channel: String,
    pub revision: Option<i64>,
}

/// Configuration for [`RealtimeChannelSubscriber`].
#[derive(Debug, Clone)]
pub struct RealtimeChannelConfig {
    /// Realtime WebSocket URL (`wss://.../api/v1/realtime`).
    pub url: String,
    /// Channel name to subscribe to, e.g. `"run.42"`.
    pub channel: String,
    /// Initial reconnect/grant-retry backoff cap in milliseconds (default 1000).
    pub min_retry_ms: u64,
    /// Maximum reconnect/grant-retry backoff cap in milliseconds (default 30_000).
    pub max_retry_ms: u64,
    /// Fraction of remaining grant lifetime at which to send `renew` (default 0.8).
    pub renew_fraction: f64,
}

impl RealtimeChannelConfig {
    /// Creates a config with standard backoff (1s..30s) and 80% grant renewal timing.
    pub fn new(url: impl Into<String>, channel: impl Into<String>) -> Self {
        Self {
            url: url.into(),
            channel: channel.into(),
            min_retry_ms: 1000,
            max_retry_ms: 30_000,
            renew_fraction: 0.8,
        }
    }
}

/// Background WebSocket subscriber for one Custd app realtime channel.
pub struct RealtimeChannelSubscriber {
    changes: mpsc::Receiver<ChannelChange>,
    shutdown_tx: Option<oneshot::Sender<()>>,
    task: Option<tokio::task::JoinHandle<()>>,
}

impl RealtimeChannelSubscriber {
    /// Spawns a background task that maintains the grant-authenticated channel subscription.
    ///
    /// `get_grant` is called once per grant lifetime (reused across `hello` and `subscribe`),
    /// again automatically at ~80% of the grant TTL to send `renew`, and on `grant_expired`.
    pub fn spawn<F, Fut, E>(config: RealtimeChannelConfig, get_grant: F) -> Self
    where
        F: Fn() -> Fut + Send + Sync + 'static,
        Fut: Future<Output = std::result::Result<AppRealtimeGrant, E>> + Send + 'static,
        E: std::fmt::Display + Send + 'static,
    {
        let (tx, rx) = mpsc::channel(64);
        let (shutdown_tx, shutdown_rx) = oneshot::channel();
        let task = tokio::spawn(run_subscriber(config, get_grant, tx, shutdown_rx));
        Self {
            changes: rx,
            shutdown_tx: Some(shutdown_tx),
            task: Some(task),
        }
    }

    /// Receives the next channel change notification, or `None` once the subscriber stops.
    pub async fn recv(&mut self) -> Option<ChannelChange> {
        self.changes.recv().await
    }

    /// Gracefully unsubscribes, sends a normal WebSocket close (`1000`), and waits for shutdown.
    pub async fn close(mut self) {
        if let Some(tx) = self.shutdown_tx.take() {
            let _ = tx.send(());
        }
        if let Some(task) = self.task.take() {
            let _ = task.await;
        }
    }
}

impl Drop for RealtimeChannelSubscriber {
    fn drop(&mut self) {
        if let Some(tx) = self.shutdown_tx.take() {
            let _ = tx.send(());
        }
    }
}

#[derive(Serialize)]
#[serde(tag = "type")]
enum ClientFrame<'a> {
    #[serde(rename = "hello")]
    Hello { mode: &'a str, grant: &'a str },
    #[serde(rename = "subscribe")]
    Subscribe {
        subscription: &'a str,
        channel: &'a str,
        grant: &'a str,
    },
    #[serde(rename = "renew")]
    Renew {
        subscription: &'a str,
        grant: &'a str,
    },
    #[serde(rename = "unsubscribe")]
    Unsubscribe { subscription: &'a str },
}

#[derive(Deserialize)]
struct ServerFrame {
    #[serde(rename = "type")]
    frame_type: Option<String>,
    subscription: Option<String>,
    channel: Option<String>,
    revision: Option<i64>,
    code: Option<String>,
}

async fn run_subscriber<F, Fut, E>(
    config: RealtimeChannelConfig,
    get_grant: F,
    changes_tx: mpsc::Sender<ChannelChange>,
    mut shutdown_rx: oneshot::Receiver<()>,
) where
    F: Fn() -> Fut + Send + Sync + 'static,
    Fut: Future<Output = std::result::Result<AppRealtimeGrant, E>> + Send + 'static,
    E: std::fmt::Display + Send + 'static,
{
    let rng = SystemRandom::new();
    let mut cached_grant: Option<AppRealtimeGrant> = None;
    let mut connect_attempts: u32 = 0;

    loop {
        if shutdown_rx.try_recv().is_ok() || changes_tx.is_closed() {
            return;
        }

        // Obtain a valid grant before connecting (reuse if still fresh with margin).
        let grant = match valid_cached_grant(&cached_grant) {
            Some(existing) => existing,
            None => match fetch_grant_with_shutdown(&get_grant, &mut shutdown_rx).await {
                FetchOutcome::Shutdown => return,
                FetchOutcome::Grant(g) => {
                    cached_grant = Some(g.clone());
                    g
                }
                FetchOutcome::Failed => {
                    let delay = jittered_backoff(
                        &rng,
                        config.min_retry_ms,
                        config.max_retry_ms,
                        connect_attempts,
                    );
                    connect_attempts = connect_attempts.saturating_add(1);
                    if sleep_or_shutdown(delay, &mut shutdown_rx).await {
                        return;
                    }
                    continue;
                }
            },
        };

        let connect_result = tokio::select! {
            biased;
            _ = &mut shutdown_rx => return,
            res = connect_async(&config.url) => res,
        };

        let (mut ws, _) = match connect_result {
            Ok(pair) => pair,
            Err(_) => {
                let delay = jittered_backoff(
                    &rng,
                    config.min_retry_ms,
                    config.max_retry_ms,
                    connect_attempts,
                );
                connect_attempts = connect_attempts.saturating_add(1);
                if sleep_or_shutdown(delay, &mut shutdown_rx).await {
                    return;
                }
                continue;
            }
        };

        // Send grant-based hello.
        if send_json(
            &mut ws,
            &ClientFrame::Hello {
                mode: "app",
                grant: &grant.token,
            },
        )
        .await
        .is_err()
        {
            let delay = jittered_backoff(
                &rng,
                config.min_retry_ms,
                config.max_retry_ms,
                connect_attempts,
            );
            connect_attempts = connect_attempts.saturating_add(1);
            if sleep_or_shutdown(delay, &mut shutdown_rx).await {
                return;
            }
            continue;
        }

        let mut subscribed = false;
        let mut grant_retries: u32 = 0;
        let mut renew_deadline: Option<tokio::time::Instant> = None;
        let mut refused_forever = false;

        loop {
            let renew_fut = async {
                match renew_deadline {
                    Some(deadline) => tokio::time::sleep_until(deadline).await,
                    None => std::future::pending::<()>().await,
                }
            };

            tokio::select! {
                biased;
                _ = &mut shutdown_rx => {
                    let _ = send_json(&mut ws, &ClientFrame::Unsubscribe { subscription: SUBSCRIPTION_ID }).await;
                    let _ = ws.send(Message::Close(Some(CloseFrame {
                        code: CloseCode::Normal,
                        reason: "subscriber closed".into(),
                    }))).await;
                    return;
                }
                () = renew_fut => {
                    renew_deadline = None;
                    if !subscribed {
                        continue;
                    }
                    match fetch_grant_with_shutdown(&get_grant, &mut shutdown_rx).await {
                        FetchOutcome::Shutdown => {
                            let _ = send_json(&mut ws, &ClientFrame::Unsubscribe { subscription: SUBSCRIPTION_ID }).await;
                            let _ = ws.send(Message::Close(Some(CloseFrame {
                                code: CloseCode::Normal,
                                reason: "subscriber closed".into(),
                            }))).await;
                            return;
                        }
                        FetchOutcome::Grant(fresh) => {
                            grant_retries = 0;
                            let token = fresh.token.clone();
                            cached_grant = Some(fresh.clone());
                            if send_json(&mut ws, &ClientFrame::Renew {
                                subscription: SUBSCRIPTION_ID,
                                grant: &token,
                            }).await.is_err() {
                                break;
                            }
                            renew_deadline = next_renew_instant(&fresh, config.renew_fraction);
                        }
                        FetchOutcome::Failed => {
                            let retry_delay = jittered_backoff(&rng, config.min_retry_ms, config.max_retry_ms, grant_retries);
                            grant_retries = grant_retries.saturating_add(1);
                            renew_deadline = Some(tokio::time::Instant::now() + retry_delay);
                        }
                    }
                }
                msg = ws.next() => {
                    match msg {
                        Some(Ok(Message::Text(text))) => {
                            let Ok(frame) = serde_json::from_str::<ServerFrame>(&text) else {
                                continue;
                            };
                            match frame.frame_type.as_deref() {
                                Some("ready") => {
                                    connect_attempts = 0;
                                    let active_grant = match valid_cached_grant(&cached_grant) {
                                        Some(existing) => existing,
                                        None => match fetch_grant_with_shutdown(&get_grant, &mut shutdown_rx).await {
                                            FetchOutcome::Shutdown => return,
                                            FetchOutcome::Grant(g) => {
                                                cached_grant = Some(g.clone());
                                                g
                                            }
                                            FetchOutcome::Failed => {
                                                break;
                                            }
                                        },
                                    };
                                    if send_json(&mut ws, &ClientFrame::Subscribe {
                                        subscription: SUBSCRIPTION_ID,
                                        channel: &config.channel,
                                        grant: &active_grant.token,
                                    }).await.is_err() {
                                        break;
                                    }
                                }
                                Some("subscribed") if frame.subscription.as_deref() == Some(SUBSCRIPTION_ID) => {
                                    subscribed = true;
                                    grant_retries = 0;
                                    if let Some(ref g) = cached_grant {
                                        renew_deadline = next_renew_instant(g, config.renew_fraction);
                                    }
                                    if changes_tx.send(ChannelChange {
                                        channel: config.channel.clone(),
                                        revision: frame.revision,
                                    }).await.is_err() {
                                        return;
                                    }
                                }
                                Some("channel.changed") if frame.subscription.as_deref() == Some(SUBSCRIPTION_ID) => {
                                    let channel = frame.channel.unwrap_or_else(|| config.channel.clone());
                                    if changes_tx.send(ChannelChange {
                                        channel,
                                        revision: frame.revision,
                                    }).await.is_err() {
                                        return;
                                    }
                                }
                                Some("refused") if frame.subscription.as_deref() == Some(SUBSCRIPTION_ID) => {
                                    subscribed = false;
                                    renew_deadline = None;
                                    cached_grant = None;
                                    if frame.code.as_deref() == Some("grant_expired") {
                                        // Fetch a fresh grant immediately and resubscribe on this socket.
                                        match fetch_grant_with_shutdown(&get_grant, &mut shutdown_rx).await {
                                            FetchOutcome::Shutdown => return,
                                            FetchOutcome::Grant(fresh) => {
                                                let token = fresh.token.clone();
                                                cached_grant = Some(fresh);
                                                if send_json(&mut ws, &ClientFrame::Subscribe {
                                                    subscription: SUBSCRIPTION_ID,
                                                    channel: &config.channel,
                                                    grant: &token,
                                                }).await.is_err() {
                                                    break;
                                                }
                                            }
                                            FetchOutcome::Failed => break,
                                        }
                                    } else {
                                        // grant_refused or unknown refusal: drop connection and retry with backoff.
                                        break;
                                    }
                                }
                                _ => {}
                            }
                        }
                        Some(Ok(Message::Ping(payload))) => {
                            if ws.send(Message::Pong(payload)).await.is_err() {
                                break;
                            }
                        }
                        Some(Ok(Message::Close(frame))) => {
                            if let Some(cf) = frame
                                && u16::from(cf.code) == CLOSE_REFUSED
                            {
                                refused_forever = true;
                            }
                            break;
                        }
                        Some(Ok(_)) => {}
                        Some(Err(_)) | None => break,
                    }
                }
            }
        }

        if refused_forever {
            return;
        }

        let delay = jittered_backoff(
            &rng,
            config.min_retry_ms,
            config.max_retry_ms,
            connect_attempts,
        );
        connect_attempts = connect_attempts.saturating_add(1);
        if sleep_or_shutdown(delay, &mut shutdown_rx).await {
            return;
        }
    }
}

enum FetchOutcome {
    Grant(AppRealtimeGrant),
    Failed,
    Shutdown,
}

async fn fetch_grant_with_shutdown<F, Fut, E>(
    get_grant: &F,
    shutdown_rx: &mut oneshot::Receiver<()>,
) -> FetchOutcome
where
    F: Fn() -> Fut,
    Fut: Future<Output = std::result::Result<AppRealtimeGrant, E>>,
{
    tokio::select! {
        biased;
        _ = shutdown_rx => FetchOutcome::Shutdown,
        res = get_grant() => match res {
            Ok(grant) => FetchOutcome::Grant(grant),
            Err(_) => FetchOutcome::Failed,
        }
    }
}

async fn sleep_or_shutdown(duration: Duration, shutdown_rx: &mut oneshot::Receiver<()>) -> bool {
    tokio::select! {
        biased;
        _ = shutdown_rx => true,
        () = tokio::time::sleep(duration) => false,
    }
}

async fn send_json<S, T>(ws: &mut S, frame: &T) -> std::result::Result<(), ()>
where
    S: SinkExt<Message> + Unpin,
    T: Serialize,
{
    let text = serde_json::to_string(frame).map_err(|_| ())?;
    ws.send(Message::Text(text.into())).await.map_err(|_| ())
}

fn valid_cached_grant(cached: &Option<AppRealtimeGrant>) -> Option<AppRealtimeGrant> {
    let grant = cached.as_ref()?;
    let remaining = grant_remaining(grant)?;
    if remaining > GRANT_REUSE_MARGIN {
        Some(grant.clone())
    } else {
        None
    }
}

fn next_renew_instant(
    grant: &AppRealtimeGrant,
    renew_fraction: f64,
) -> Option<tokio::time::Instant> {
    let remaining = grant_remaining(grant)?;
    let clamped = renew_fraction.clamp(0.1, 0.95);
    let wait = Duration::from_secs_f64(remaining.as_secs_f64() * clamped);
    Some(tokio::time::Instant::now() + wait)
}

fn grant_remaining(grant: &AppRealtimeGrant) -> Option<Duration> {
    let expires_at = parse_rfc3339(&grant.expires_at)?;
    Some(
        expires_at
            .duration_since(SystemTime::now())
            .unwrap_or(Duration::ZERO),
    )
}

fn jittered_backoff(rng: &SystemRandom, min_ms: u64, max_ms: u64, attempt: u32) -> Duration {
    let cap = min_ms
        .saturating_mul(1u64.checked_shl(attempt.min(30)).unwrap_or(u64::MAX))
        .min(max_ms);
    if cap == 0 {
        return Duration::ZERO;
    }
    let mut bytes = [0u8; 8];
    let rand_u64 = if rng.fill(&mut bytes).is_ok() {
        u64::from_le_bytes(bytes)
    } else {
        cap / 2
    };
    Duration::from_millis(rand_u64 % (cap + 1))
}

/// Minimal RFC 3339 UTC/offset timestamp parser (`YYYY-MM-DDTHH:MM:SS(.frac)?(Z|±HH:MM)`).
fn parse_rfc3339(input: &str) -> Option<SystemTime> {
    let s = input.trim();
    if s.len() < 20 {
        return None;
    }
    let bytes = s.as_bytes();
    if bytes[4] != b'-'
        || bytes[7] != b'-'
        || (bytes[10] != b'T' && bytes[10] != b't')
        || bytes[13] != b':'
        || bytes[16] != b':'
    {
        return None;
    }
    let year: i64 = s[0..4].parse().ok()?;
    let month: u32 = s[5..7].parse().ok()?;
    let day: u32 = s[8..10].parse().ok()?;
    let hour: u32 = s[11..13].parse().ok()?;
    let minute: u32 = s[14..16].parse().ok()?;
    let second: u32 = s[17..19].parse().ok()?;
    if !(1..=12).contains(&month)
        || !(1..=31).contains(&day)
        || hour > 23
        || minute > 59
        || second > 60
    {
        return None;
    }

    let mut rest = &s[19..];
    let mut nanos: u32 = 0;
    if let Some(after_dot) = rest.strip_prefix('.') {
        let frac_len = after_dot.bytes().take_while(|b| b.is_ascii_digit()).count();
        if frac_len == 0 {
            return None;
        }
        let frac_str = &after_dot[..frac_len.min(9)];
        let mut scale: u32 = 1_000_000_000;
        for b in frac_str.bytes() {
            scale /= 10;
            nanos += u32::from(b - b'0') * scale;
        }
        rest = &after_dot[frac_len..];
    }

    let offset_secs: i64 = if rest == "Z" || rest == "z" {
        0
    } else if rest.len() == 6 && (rest.starts_with('+') || rest.starts_with('-')) {
        let sign = if rest.starts_with('+') { 1i64 } else { -1i64 };
        if rest.as_bytes()[3] != b':' {
            return None;
        }
        let oh: i64 = rest[1..3].parse().ok()?;
        let om: i64 = rest[4..6].parse().ok()?;
        sign * (oh * 3600 + om * 60)
    } else {
        return None;
    };

    let days = days_from_civil(year, month, day);
    let secs = days * 86_400 + i64::from(hour) * 3600 + i64::from(minute) * 60 + i64::from(second)
        - offset_secs;
    if secs >= 0 {
        Some(UNIX_EPOCH + Duration::new(secs as u64, nanos))
    } else {
        UNIX_EPOCH.checked_sub(Duration::new(secs.unsigned_abs(), 0))
    }
}

/// Howard Hinnant's civil-to-days algorithm (days since 1970-01-01).
fn days_from_civil(year: i64, month: u32, day: u32) -> i64 {
    let y = year - i64::from(month <= 2);
    let era = if y >= 0 { y } else { y - 399 } / 400;
    let yoe = (y - era * 400) as u64;
    let m = u64::from(month);
    let d = u64::from(day);
    let doy = (153 * (if m > 2 { m - 3 } else { m + 9 }) + 2) / 5 + d - 1;
    let doe = yoe * 365 + yoe / 4 - yoe / 100 + doy;
    era * 146_097 + (doe as i64) - 719_468
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn derives_ws_and_wss_urls() {
        assert_eq!(
            app_realtime_url("https://api.custd.com/").unwrap(),
            "wss://api.custd.com/api/v1/realtime"
        );
        assert_eq!(
            app_realtime_url("http://localhost:8080").unwrap(),
            "ws://localhost:8080/api/v1/realtime"
        );
    }

    #[test]
    fn parses_rfc3339_timestamps() {
        let parsed = parse_rfc3339("2026-12-15T18:00:00Z").unwrap();
        let secs = parsed.duration_since(UNIX_EPOCH).unwrap().as_secs();
        assert_eq!(secs, 1_797_357_600);

        let with_offset = parse_rfc3339("2026-12-15T20:00:00+02:00").unwrap();
        assert_eq!(
            with_offset.duration_since(UNIX_EPOCH).unwrap().as_secs(),
            secs
        );
    }
}

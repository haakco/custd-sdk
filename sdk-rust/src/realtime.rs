//! Async WebSocket subscriber for Custd app realtime channels (gated behind the `realtime` feature).
//!
//! Connects with a listen-only grant (`{"type":"hello","mode":"app","grant":"..."}`), subscribes to
//! a named channel, renews the grant automatically at ~80% of its lifetime, recovers from
//! `grant_expired`, and reconnects with full-jittered exponential backoff.

use std::future::Future;
use std::time::{Duration, SystemTime};

use futures_util::{SinkExt, StreamExt};
use ring::rand::{SecureRandom, SystemRandom};
use serde::{Deserialize, Serialize};
use tokio::sync::{mpsc, oneshot};
use tokio_tungstenite::connect_async;
use tokio_tungstenite::tungstenite::Message;
use tokio_tungstenite::tungstenite::protocol::CloseFrame;
use tokio_tungstenite::tungstenite::protocol::frame::coding::CloseCode;
use url::Url;

use crate::app_realtime::AppRealtimeGrant;
use crate::rfc3339::parse_rfc3339;
use crate::{Error, Result};

/// Path of Custd's realtime WebSocket endpoint on an API origin.
pub const APP_REALTIME_PATH: &str = "/api/v1/realtime";

const SUBSCRIPTION_ID: &str = "s1";
const CLOSE_REFUSED: u16 = 1008;
const CLOSE_TRY_AGAIN_LATER: u16 = 1013;
const CLOSE_EXPIRED: u16 = 4001;
const MAX_REFUSED_RETRIES: u32 = 3;
const GRANT_REUSE_MARGIN: Duration = Duration::from_secs(1);
const MIN_SPIN_BACKOFF_MS: u64 = 1000;
const GRANT_EXPIRED_REPEAT_WINDOW: Duration = Duration::from_secs(5);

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
    Renew { grant: &'a str },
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
    let mut refused_retries: u32 = 0;
    let mut expired_close_retries: u32 = 0;

    loop {
        if shutdown_rx.try_recv().is_ok() || changes_tx.is_closed() {
            return;
        }

        // Obtain a valid grant before connecting (reuse if still fresh with margin).
        let mut active_grant = match valid_cached_grant(&cached_grant) {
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
                grant: &active_grant.token,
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
        let mut grant_expired_retries: u32 = 0;
        let mut last_grant_expired: Option<tokio::time::Instant> = None;
        let mut zero_remaining_retries: u32 = 0;
        let mut renew_deadline: Option<tokio::time::Instant> = None;
        let mut subscribe_retry_deadline: Option<tokio::time::Instant> = None;
        let mut refused_forever = false;

        loop {
            let renew_fut = sleep_until_optional(renew_deadline);
            let subscribe_retry_fut = sleep_until_optional(subscribe_retry_deadline);

            tokio::select! {
                biased;
                _ = &mut shutdown_rx => {
                    close_gracefully(&mut ws).await;
                    return;
                }
                () = renew_fut => {
                    renew_deadline = None;
                    if !subscribed {
                        continue;
                    }
                    match fetch_grant_with_shutdown(&get_grant, &mut shutdown_rx).await {
                        FetchOutcome::Shutdown => {
                            close_gracefully(&mut ws).await;
                            return;
                        }
                        FetchOutcome::Grant(fresh) => {
                            grant_retries = 0;
                            let token = fresh.token.clone();
                            cached_grant = Some(fresh.clone());
                            active_grant = fresh;
                            if send_json(&mut ws, &ClientFrame::Renew { grant: &token })
                                .await
                                .is_err()
                            {
                                break;
                            }
                            renew_deadline = Some(next_renew_instant(
                                &active_grant,
                                config.renew_fraction,
                                config.min_retry_ms,
                                config.max_retry_ms,
                                &mut zero_remaining_retries,
                            ));
                        }
                        FetchOutcome::Failed => {
                            let retry_delay = jittered_backoff(
                                &rng,
                                config.min_retry_ms,
                                config.max_retry_ms,
                                grant_retries,
                            );
                            grant_retries = grant_retries.saturating_add(1);
                            renew_deadline = Some(tokio::time::Instant::now() + retry_delay);
                        }
                    }
                }
                () = subscribe_retry_fut => {
                    subscribe_retry_deadline = None;
                    match fetch_grant_with_shutdown(&get_grant, &mut shutdown_rx).await {
                        FetchOutcome::Shutdown => {
                            close_gracefully(&mut ws).await;
                            return;
                        }
                        FetchOutcome::Grant(fresh) => {
                            let token = fresh.token.clone();
                            cached_grant = Some(fresh.clone());
                            active_grant = fresh;
                            if send_json(
                                &mut ws,
                                &ClientFrame::Subscribe {
                                    subscription: SUBSCRIPTION_ID,
                                    channel: &config.channel,
                                    grant: &token,
                                },
                            )
                            .await
                            .is_err()
                            {
                                break;
                            }
                        }
                        FetchOutcome::Failed => {
                            let retry_delay = jittered_backoff_nonzero(
                                &rng,
                                config.min_retry_ms,
                                config.max_retry_ms,
                                grant_retries,
                            );
                            grant_retries = grant_retries.saturating_add(1);
                            subscribe_retry_deadline = Some(tokio::time::Instant::now() + retry_delay);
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
                                    refused_retries = 0;
                                    if send_json(
                                        &mut ws,
                                        &ClientFrame::Subscribe {
                                            subscription: SUBSCRIPTION_ID,
                                            channel: &config.channel,
                                            grant: &active_grant.token,
                                        },
                                    )
                                    .await
                                    .is_err()
                                    {
                                        break;
                                    }
                                }
                                Some("subscribed") if frame.subscription.as_deref() == Some(SUBSCRIPTION_ID) => {
                                    subscribed = true;
                                    grant_retries = 0;
                                    subscribe_retry_deadline = None;
                                    renew_deadline = Some(next_renew_instant(
                                        &active_grant,
                                        config.renew_fraction,
                                        config.min_retry_ms,
                                        config.max_retry_ms,
                                        &mut zero_remaining_retries,
                                    ));
                                    if changes_tx
                                        .send(ChannelChange {
                                            channel: config.channel.clone(),
                                            revision: frame.revision,
                                        })
                                        .await
                                        .is_err()
                                    {
                                        return;
                                    }
                                }
                                Some("channel.changed") if frame.subscription.as_deref() == Some(SUBSCRIPTION_ID) => {
                                    expired_close_retries = 0;
                                    grant_expired_retries = 0;
                                    last_grant_expired = None;
                                    let channel = frame.channel.unwrap_or_else(|| config.channel.clone());
                                    if changes_tx
                                        .send(ChannelChange {
                                            channel,
                                            revision: frame.revision,
                                        })
                                        .await
                                        .is_err()
                                    {
                                        return;
                                    }
                                }
                                Some("refused") if frame.subscription.as_deref() == Some(SUBSCRIPTION_ID) => {
                                    subscribed = false;
                                    renew_deadline = None;
                                    subscribe_retry_deadline = None;
                                    cached_grant = None;
                                    if frame.code.as_deref() == Some("grant_expired") {
                                        let recent = last_grant_expired
                                            .is_some_and(|at| at.elapsed() < GRANT_EXPIRED_REPEAT_WINDOW);
                                        if !recent {
                                            grant_expired_retries = 0;
                                        }
                                        last_grant_expired = Some(tokio::time::Instant::now());
                                        if grant_expired_retries == 0 {
                                            grant_expired_retries = 1;
                                            match fetch_grant_with_shutdown(&get_grant, &mut shutdown_rx).await {
                                                FetchOutcome::Shutdown => {
                                                    close_gracefully(&mut ws).await;
                                                    return;
                                                }
                                                FetchOutcome::Grant(fresh) => {
                                                    let token = fresh.token.clone();
                                                    cached_grant = Some(fresh.clone());
                                                    active_grant = fresh;
                                                    if send_json(
                                                        &mut ws,
                                                        &ClientFrame::Subscribe {
                                                            subscription: SUBSCRIPTION_ID,
                                                            channel: &config.channel,
                                                            grant: &token,
                                                        },
                                                    )
                                                    .await
                                                    .is_err()
                                                    {
                                                        break;
                                                    }
                                                }
                                                FetchOutcome::Failed => {
                                                    let retry_delay = jittered_backoff_nonzero(
                                                        &rng,
                                                        config.min_retry_ms,
                                                        config.max_retry_ms,
                                                        grant_retries,
                                                    );
                                                    grant_retries = grant_retries.saturating_add(1);
                                                    subscribe_retry_deadline =
                                                        Some(tokio::time::Instant::now() + retry_delay);
                                                }
                                            }
                                        } else {
                                            let delay = spin_backoff(
                                                config.min_retry_ms,
                                                config.max_retry_ms,
                                                grant_expired_retries.saturating_sub(1),
                                            );
                                            grant_expired_retries = grant_expired_retries.saturating_add(1);
                                            subscribe_retry_deadline = Some(tokio::time::Instant::now() + delay);
                                        }
                                    } else {
                                        // grant_refused or unknown refusal: back off before fetching a fresh grant.
                                        let delay = jittered_backoff_nonzero(
                                            &rng,
                                            config.min_retry_ms,
                                            config.max_retry_ms,
                                            grant_retries,
                                        );
                                        grant_retries = grant_retries.saturating_add(1);
                                        subscribe_retry_deadline = Some(tokio::time::Instant::now() + delay);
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
                            if let Some(cf) = frame {
                                match u16::from(cf.code) {
                                    CLOSE_REFUSED => {
                                        cached_grant = None;
                                        refused_retries = refused_retries.saturating_add(1);
                                        if refused_retries > MAX_REFUSED_RETRIES {
                                            refused_forever = true;
                                        }
                                    }
                                    CLOSE_EXPIRED => {
                                        cached_grant = None;
                                        expired_close_retries = expired_close_retries.saturating_add(1);
                                    }
                                    CLOSE_TRY_AGAIN_LATER => {
                                        expired_close_retries = 0;
                                    }
                                    _ => {
                                        expired_close_retries = 0;
                                    }
                                }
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

        let backoff_attempt = connect_attempts.max(expired_close_retries.saturating_sub(1));
        let delay = jittered_backoff(
            &rng,
            config.min_retry_ms,
            config.max_retry_ms,
            backoff_attempt,
        );
        connect_attempts = connect_attempts.saturating_add(1);
        if sleep_or_shutdown(delay, &mut shutdown_rx).await {
            return;
        }
    }
}

async fn sleep_until_optional(deadline: Option<tokio::time::Instant>) {
    match deadline {
        Some(instant) => tokio::time::sleep_until(instant).await,
        None => std::future::pending::<()>().await,
    }
}

async fn close_gracefully<S>(ws: &mut S)
where
    S: SinkExt<Message> + Unpin,
{
    let _ = send_json(
        ws,
        &ClientFrame::Unsubscribe {
            subscription: SUBSCRIPTION_ID,
        },
    )
    .await;
    let _ = ws
        .send(Message::Close(Some(CloseFrame {
            code: CloseCode::Normal,
            reason: "subscriber closed".into(),
        })))
        .await;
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
    min_retry_ms: u64,
    max_retry_ms: u64,
    zero_remaining_retries: &mut u32,
) -> tokio::time::Instant {
    match grant_remaining(grant) {
        Some(remaining) if !remaining.is_zero() => {
            *zero_remaining_retries = 0;
            let clamped = renew_fraction.clamp(0.1, 0.95);
            let wait = Duration::from_secs_f64(remaining.as_secs_f64() * clamped);
            tokio::time::Instant::now() + wait
        }
        _ => {
            let wait = spin_backoff(min_retry_ms, max_retry_ms, *zero_remaining_retries);
            *zero_remaining_retries = zero_remaining_retries.saturating_add(1);
            tokio::time::Instant::now() + wait
        }
    }
}

fn spin_backoff(min_retry_ms: u64, max_retry_ms: u64, attempt: u32) -> Duration {
    let base_ms = min_retry_ms.max(MIN_SPIN_BACKOFF_MS);
    let max_ms = max_retry_ms.max(base_ms);
    let delay_ms = base_ms
        .saturating_mul(1u64.checked_shl(attempt.min(30)).unwrap_or(u64::MAX))
        .min(max_ms);
    Duration::from_millis(delay_ms)
}

fn jittered_backoff_nonzero(
    rng: &SystemRandom,
    min_ms: u64,
    max_ms: u64,
    attempt: u32,
) -> Duration {
    let delay = jittered_backoff(rng, min_ms, max_ms, attempt);
    if min_ms > 0 && delay.is_zero() {
        Duration::from_millis(1)
    } else {
        delay
    }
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
    fn spin_backoff_enforces_one_second_floor_and_exponential_cap() {
        assert_eq!(spin_backoff(20, 30_000, 0), Duration::from_secs(1));
        assert_eq!(spin_backoff(20, 30_000, 1), Duration::from_secs(2));
        assert_eq!(spin_backoff(20, 30_000, 2), Duration::from_secs(4));
        assert_eq!(spin_backoff(20, 3_000, 3), Duration::from_secs(3));
        assert_eq!(spin_backoff(20, 80, 0), Duration::from_secs(1));
    }
}

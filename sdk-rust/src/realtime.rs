//! Async WebSocket subscriber for Custd app realtime channels (gated behind the `realtime` feature).
//!
//! Connects with a listen-only grant (`{"type":"hello","mode":"app","grant":"..."}`), subscribes to
//! a named channel, renews the grant automatically at ~80% of its lifetime, recovers from
//! `grant_expired`, and reconnects with full-jittered exponential backoff. A connection that goes
//! silent is replaced too.

use std::future::Future;
use std::time::{Duration, SystemTime};

use futures_util::{SinkExt, StreamExt};
use ring::rand::{SecureRandom, SystemRandom};
use serde::{Deserialize, Serialize};
use tokio::sync::{mpsc, oneshot, watch};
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
const CLOSE_EXPIRED: u16 = 4001;
/// Quick retries after a refused connection (each with a fresh grant) before retrying slowly.
const MAX_REFUSED_RETRIES: u32 = 3;
/// The wait between tries once the quick retries are used up: a random time in this range.
const MIN_REFUSED_RETRY_MS: u64 = 2 * 60_000;
const MAX_REFUSED_RETRY_MS: u64 = 5 * 60_000;
/// How long a subscription must last before the failures that came before it are forgotten. A
/// server that accepts a connection and then closes it would otherwise be retried at full speed.
const STABLE_SUBSCRIPTION: Duration = Duration::from_secs(10);
const GRANT_REUSE_MARGIN: Duration = Duration::from_secs(1);
const MIN_SPIN_BACKOFF_MS: u64 = 1000;
/// How long a grant request, connecting, the server's `ready` or one write may take.
const ANSWER_TIMEOUT: Duration = Duration::from_secs(15);
const CLOSE_TIMEOUT: Duration = Duration::from_secs(2);
/// The server's ping interval when `ready` names none.
const DEFAULT_HEARTBEAT_SECONDS: u64 = 25;
/// Unread changes to keep. Past this the newest change replaces the one before it.
const MAX_UNREAD_CHANGES: usize = 64;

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

/// Whether changes are arriving, from [`RealtimeChannelSubscriber::state`].
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum RealtimeChannelState {
    /// The first connection is being made.
    Connecting,
    /// The channel is subscribed: changes arrive as they happen.
    Live,
    /// The connection, the grant or the subscription failed, or the subscriber stopped. It keeps
    /// trying until it is closed; poll until it is live again.
    Down,
}

/// Background WebSocket subscriber for one Custd app realtime channel.
pub struct RealtimeChannelSubscriber {
    changes: mpsc::Receiver<ChannelChange>,
    state: watch::Receiver<RealtimeChannelState>,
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
        let (tx, rx) = mpsc::channel(MAX_UNREAD_CHANGES);
        let (state_tx, state) = watch::channel(RealtimeChannelState::Connecting);
        let (shutdown_tx, shutdown_rx) = oneshot::channel();
        let task = tokio::spawn(run_subscriber(
            config,
            get_grant,
            tx,
            StateReporter(state_tx),
            shutdown_rx,
        ));
        Self {
            changes: rx,
            state,
            shutdown_tx: Some(shutdown_tx),
            task: Some(task),
        }
    }

    /// The state right now.
    pub fn state(&self) -> RealtimeChannelState {
        *self.state.borrow()
    }

    /// Watches the state apart from [`recv`](Self::recv), so both fit in one `tokio::select!`.
    ///
    /// Only the newest state is kept, so a slow reader never holds the subscriber up. Its
    /// `changed()` fails once the subscriber has stopped.
    pub fn state_changes(&self) -> watch::Receiver<RealtimeChannelState> {
        self.state.clone()
    }

    /// Receives the next channel change notification, or `None` once the subscriber stops.
    ///
    /// A reader that falls far behind misses revisions in between, never the newest one.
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

/// Publishes the state and, when the background task ends for any reason, `Down`.
struct StateReporter(watch::Sender<RealtimeChannelState>);

impl StateReporter {
    fn set(&self, state: RealtimeChannelState) {
        self.0.send_if_modified(|current| {
            let changed = *current != state;
            *current = state;
            changed
        });
    }
}

impl Drop for StateReporter {
    fn drop(&mut self) {
        self.set(RealtimeChannelState::Down);
    }
}

/// Hands changes to the reader without ever waiting for it.
struct ChangeQueue {
    tx: mpsc::Sender<ChannelChange>,
    /// The newest change, while the reader is too far behind to take it.
    overflow: Option<ChannelChange>,
}

impl ChangeQueue {
    fn push(&mut self, change: ChannelChange) {
        if self.overflow.is_some() {
            self.overflow = Some(change);
        } else if let Err(mpsc::error::TrySendError::Full(change)) = self.tx.try_send(change) {
            self.overflow = Some(change);
        }
    }

    /// Delivers the overflow once the reader has room; waits forever when there is none.
    async fn flush(&mut self) {
        if self.overflow.is_none() {
            std::future::pending::<()>().await;
        }
        if let (Ok(permit), Some(change)) = (self.tx.reserve().await, self.overflow.take()) {
            permit.send(change);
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
    #[serde(rename = "heartbeatSeconds")]
    heartbeat_seconds: Option<u64>,
}

async fn run_subscriber<F, Fut, E>(
    config: RealtimeChannelConfig,
    get_grant: F,
    changes_tx: mpsc::Sender<ChannelChange>,
    state: StateReporter,
    mut shutdown_rx: oneshot::Receiver<()>,
) where
    F: Fn() -> Fut + Send + Sync + 'static,
    Fut: Future<Output = std::result::Result<AppRealtimeGrant, E>> + Send + 'static,
    E: std::fmt::Display + Send + 'static,
{
    let rng = SystemRandom::new();
    let mut changes = ChangeQueue {
        tx: changes_tx,
        overflow: None,
    };
    let mut cached_grant: Option<AppRealtimeGrant> = None;
    let mut connect_attempts: u32 = 0;
    let mut refused_retries: u32 = 0;
    let mut grant_retries: u32 = 0;

    loop {
        if shutdown_rx.try_recv().is_ok() || changes.tx.is_closed() {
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
                    state.set(RealtimeChannelState::Down);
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
            res = tokio::time::timeout(ANSWER_TIMEOUT, connect_async(&config.url)) => res,
        };

        let (mut ws, _) = match connect_result {
            Ok(Ok(pair)) => pair,
            Ok(Err(_)) | Err(_) => {
                state.set(RealtimeChannelState::Down);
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
            state.set(RealtimeChannelState::Down);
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
        let mut limited = false;
        let mut idle_limit: Option<Duration> = None;
        let mut silent_until = tokio::time::Instant::now() + ANSWER_TIMEOUT;
        let mut grant_expired_retries: u32 = 0;
        let mut stable_deadline: Option<tokio::time::Instant> = None;
        let mut zero_remaining_retries: u32 = 0;
        let mut renew_deadline: Option<tokio::time::Instant> = None;
        let mut subscribe_retry_deadline: Option<tokio::time::Instant> = None;

        loop {
            let renew_fut = sleep_until_optional(renew_deadline);
            let subscribe_retry_fut = sleep_until_optional(subscribe_retry_deadline);
            let stable_fut = sleep_until_optional(stable_deadline);

            tokio::select! {
                biased;
                _ = &mut shutdown_rx => {
                    close_gracefully(&mut ws).await;
                    return;
                }
                () = stable_fut => {
                    stable_deadline = None;
                    connect_attempts = 0;
                    refused_retries = 0;
                    grant_retries = 0;
                    grant_expired_retries = 0;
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
                () = changes.flush() => {}
                msg = ws.next() => {
                    if let Some(limit) = idle_limit {
                        silent_until = tokio::time::Instant::now() + limit;
                    }
                    match msg {
                        Some(Ok(Message::Text(text))) => {
                            let Ok(frame) = serde_json::from_str::<ServerFrame>(&text) else {
                                continue;
                            };
                            match frame.frame_type.as_deref() {
                                Some("ready") => {
                                    let limit = idle_limit_for(frame.heartbeat_seconds);
                                    idle_limit = Some(limit);
                                    silent_until = tokio::time::Instant::now() + limit;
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
                                    stable_deadline =
                                        Some(tokio::time::Instant::now() + STABLE_SUBSCRIPTION);
                                    subscribe_retry_deadline = None;
                                    renew_deadline = Some(next_renew_instant(
                                        &active_grant,
                                        config.renew_fraction,
                                        config.min_retry_ms,
                                        config.max_retry_ms,
                                        &mut zero_remaining_retries,
                                    ));
                                    state.set(RealtimeChannelState::Live);
                                    changes.push(ChannelChange {
                                        channel: config.channel.clone(),
                                        revision: frame.revision,
                                    });
                                }
                                Some("channel.changed") if frame.subscription.as_deref() == Some(SUBSCRIPTION_ID) => {
                                    let channel = frame.channel.unwrap_or_else(|| config.channel.clone());
                                    changes.push(ChannelChange {
                                        channel,
                                        revision: frame.revision,
                                    });
                                }
                                Some("refused") if frame.subscription.as_deref() == Some(SUBSCRIPTION_ID) => {
                                    state.set(RealtimeChannelState::Down);
                                    if frame.code.as_deref() == Some("subscription_limit") {
                                        // The grant is good; only waiting for another
                                        // subscriber to leave helps.
                                        limited = true;
                                        close_gracefully(&mut ws).await;
                                        break;
                                    }
                                    subscribed = false;
                                    stable_deadline = None;
                                    renew_deadline = None;
                                    subscribe_retry_deadline = None;
                                    cached_grant = None;
                                    if frame.code.as_deref() == Some("grant_expired") {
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
                            let code = frame.map(|frame| u16::from(frame.code));
                            if matches!(code, Some(CLOSE_REFUSED | CLOSE_EXPIRED)) {
                                cached_grant = None;
                            }
                            if code == Some(CLOSE_REFUSED) {
                                refused_retries = refused_retries.saturating_add(1);
                            }
                            break;
                        }
                        Some(Ok(_)) => {}
                        Some(Err(_)) | None => break,
                    }
                }
                // Last, so a message that already arrived counts before the connection is given up.
                () = tokio::time::sleep_until(silent_until) => break,
            }
        }

        state.set(RealtimeChannelState::Down);
        let delay = if limited || refused_retries > MAX_REFUSED_RETRIES {
            slow_retry_delay(&rng)
        } else {
            jittered_backoff(
                &rng,
                config.min_retry_ms,
                config.max_retry_ms,
                connect_attempts,
            )
        };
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
    let goodbye = async {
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
    };
    // Dropping the connection ends it as well, so a peer that stopped reading holds nothing up.
    let _ = tokio::time::timeout(CLOSE_TIMEOUT, goodbye).await;
}

/// How long the server may stay silent: two missed heartbeats and some slack.
fn idle_limit_for(heartbeat_seconds: Option<u64>) -> Duration {
    let heartbeat = heartbeat_seconds
        .filter(|seconds| *seconds > 0)
        .unwrap_or(DEFAULT_HEARTBEAT_SECONDS);
    Duration::from_secs(heartbeat.min(3600)) * 5 / 2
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
        res = tokio::time::timeout(ANSWER_TIMEOUT, get_grant()) => match res {
            Ok(Ok(grant)) => FetchOutcome::Grant(grant),
            Ok(Err(_)) | Err(_) => FetchOutcome::Failed,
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
    let send = ws.send(Message::Text(text.into()));
    match tokio::time::timeout(ANSWER_TIMEOUT, send).await {
        Ok(Ok(())) => Ok(()),
        Ok(Err(_)) | Err(_) => Err(()),
    }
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

fn slow_retry_delay(rng: &SystemRandom) -> Duration {
    let spread = MAX_REFUSED_RETRY_MS - MIN_REFUSED_RETRY_MS;
    Duration::from_millis(MIN_REFUSED_RETRY_MS) + jittered_backoff(rng, spread, spread, 0)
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

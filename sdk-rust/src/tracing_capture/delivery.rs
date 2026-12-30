//! Sends finished traces from a thread of its own.

use std::sync::mpsc::{Receiver, SyncSender, sync_channel};
use std::sync::{Arc, Condvar, Mutex, PoisonError};
use std::thread;
use std::time::Duration;

use crate::SDK_IDENTITY;

use super::recorder::{FinishedTrace, Recorder};

/// How many traces may wait. More are dropped, so a slow Custd costs a bounded amount of memory.
const MAX_WAITING: usize = 32;
const CONNECT_TIMEOUT: Duration = Duration::from_secs(1);
const WHOLE_TIMEOUT: Duration = Duration::from_secs(2);
/// Requests must not each wait for a server that is not there.
const PAUSE_NS: u64 = 30_000_000_000;

/// One trace, ready to send.
pub(super) struct Delivery {
    pub url: String,
    pub authorization: String,
    pub body: String,
}

/// Returns the HTTP status, or `None` when the server cannot be reached.
type Transport = Box<dyn Fn(&Delivery) -> Option<u16> + Send>;

/// Tries each trace once, and none for 30 seconds after a failure.
pub(super) struct Sender {
    recorder: Arc<Recorder>,
    transport: Transport,
    failed_at_ns: Option<u64>,
}

impl Sender {
    pub fn new(recorder: Arc<Recorder>, transport: Transport) -> Self {
        Self {
            recorder,
            transport,
            failed_at_ns: None,
        }
    }

    pub fn send(&mut self, finished: &FinishedTrace) {
        if self.is_paused() {
            return;
        }
        let Some(delivery) = self.recorder.delivery(finished) else {
            return;
        };
        let is_accepted =
            (self.transport)(&delivery).is_some_and(|status| (200..300).contains(&status));
        if !is_accepted {
            self.failed_at_ns = Some(self.recorder.now_ns());
        }
    }

    /// A failure in the future means that the clock was set back, and is forgotten.
    fn is_paused(&self) -> bool {
        self.failed_at_ns
            .and_then(|failed_at_ns| self.recorder.now_ns().checked_sub(failed_at_ns))
            .is_some_and(|elapsed_ns| elapsed_ns < PAUSE_NS)
    }
}

fn http_transport() -> Transport {
    let config = ureq::Agent::config_builder()
        .http_status_as_error(false)
        .max_redirects(0)
        .timeout_connect(Some(CONNECT_TIMEOUT))
        .timeout_global(Some(WHOLE_TIMEOUT))
        .user_agent(SDK_IDENTITY)
        .build();
    let agent = ureq::Agent::new_with_config(config);
    Box::new(move |delivery| {
        let answer = agent
            .post(&delivery.url)
            .header("Authorization", &delivery.authorization)
            .header("Content-Type", "application/json")
            .send(&delivery.body);
        answer.ok().map(|answer| answer.status().as_u16())
    })
}

/// How many traces are waiting or being sent.
#[derive(Default)]
struct Unsent {
    count: Mutex<usize>,
    changed: Condvar,
}

impl Unsent {
    fn change(&self, step: impl FnOnce(usize) -> usize) {
        let mut count = self.count.lock().unwrap_or_else(PoisonError::into_inner);
        *count = step(*count);
        self.changed.notify_all();
    }

    fn wait_for_none(&self, timeout: Duration) -> bool {
        let count = self.count.lock().unwrap_or_else(PoisonError::into_inner);
        let (count, _) = self
            .changed
            .wait_timeout_while(count, timeout, |count| *count > 0)
            .unwrap_or_else(PoisonError::into_inner);
        *count == 0
    }
}

/// The way to the sending thread, which ends with it.
pub(super) struct Outbox {
    waiting: SyncSender<FinishedTrace>,
    unsent: Arc<Unsent>,
}

impl Outbox {
    /// `None` when the system gives no thread.
    pub fn open(recorder: Arc<Recorder>) -> Option<Self> {
        let (waiting, traces) = sync_channel(MAX_WAITING);
        let unsent = Arc::new(Unsent::default());
        let sent = unsent.clone();
        thread::Builder::new()
            .name("custd-traces".to_owned())
            .spawn(move || run(&traces, Sender::new(recorder, http_transport()), &sent))
            .ok()?;
        Some(Self { waiting, unsent })
    }

    /// Never waits.
    pub fn put(&self, finished: FinishedTrace) {
        self.unsent.change(|count| count + 1);
        if self.waiting.try_send(finished).is_err() {
            self.unsent.change(|count| count - 1);
        }
    }

    pub fn flush(&self, timeout: Duration) -> bool {
        self.unsent.wait_for_none(timeout)
    }
}

fn run(traces: &Receiver<FinishedTrace>, mut sender: Sender, unsent: &Unsent) {
    for finished in traces {
        sender.send(&finished);
        unsent.change(|count| count - 1);
    }
}

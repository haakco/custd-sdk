//! Sends an error report again after no answer, 429 or 5xx, from a thread of its own. The event ID stays the same, so
//! Custd knows a report that it already has. `contract-fixtures/error-resend.json` holds the rule for every SDK.

use std::sync::{Arc, Condvar, LazyLock, Mutex, MutexGuard, PoisonError};
use std::thread;
use std::time::{Duration, Instant};

use ring::rand::{SecureRandom, SystemRandom};

const WAITS: [Duration; 3] = [
    Duration::from_secs(2),
    Duration::from_secs(10),
    Duration::from_secs(30),
];
const JITTER: f64 = 0.2;
const MAX_RETRY_AFTER: Duration = Duration::from_secs(60);
const MAX_WAITING: usize = 10;

/// The answer to one try.
#[derive(Debug, Clone, Copy, Default)]
pub(crate) struct SendAnswer {
    /// `None` when no answer came.
    pub status: Option<u16>,
    pub retry_after: Duration,
}

impl SendAnswer {
    pub fn new(status: u16, retry_after: Option<&str>) -> Self {
        Self {
            status: Some(status),
            retry_after: retry_after_of(retry_after),
        }
    }
}

/// Zero for a header that is not whole seconds.
fn retry_after_of(header: Option<&str>) -> Duration {
    let text = header.unwrap_or_default().trim();
    if text.is_empty() || !text.bytes().all(|byte| byte.is_ascii_digit()) {
        return Duration::ZERO;
    }
    Duration::from_secs(text.parse().unwrap_or(u64::MAX))
}

/// How long to wait before the next try, or `None` to give up. `chance` is from 0 to 1.
fn resend_wait(
    waits: &[Duration],
    resends: usize,
    answer: SendAnswer,
    chance: f64,
) -> Option<Duration> {
    let is_temporary = answer
        .status
        .is_none_or(|status| status == 429 || status >= 500);
    if !is_temporary || answer.retry_after > MAX_RETRY_AFTER {
        return None;
    }
    let wait = answer.retry_after.max(*waits.get(resends)?);
    Some(wait.mul_f64(1.0 + JITTER * chance))
}

type Send = Arc<dyn Fn() -> SendAnswer + std::marker::Send + Sync>;

#[derive(Clone)]
struct Waiting {
    send: Send,
    due: Instant,
    resends: usize,
}

#[derive(Default)]
struct State {
    waiting: Vec<Waiting>,
    /// The report that is being sent keeps its place.
    is_sending: bool,
    has_thread: bool,
}

/// Holds the reports that wait for another try, in memory only. Its thread runs only while there are any.
pub(crate) struct ErrorResender {
    waits: [Duration; 3],
    state: Mutex<State>,
    changed: Condvar,
}

/// One for the whole process, so that many collectors do not hold more reports than one does.
static SHARED: LazyLock<Arc<ErrorResender>> = LazyLock::new(|| ErrorResender::new(WAITS));

impl ErrorResender {
    pub fn shared() -> &'static Arc<Self> {
        &SHARED
    }

    fn new(waits: [Duration; 3]) -> Arc<Self> {
        Arc::new(Self {
            waits,
            state: Mutex::default(),
            changed: Condvar::new(),
        })
    }

    /// Takes over a report after its first try, and returns at once. `false` means that it is not sent again.
    pub fn offer(
        self: &Arc<Self>,
        first: SendAnswer,
        send: impl Fn() -> SendAnswer + std::marker::Send + Sync + 'static,
    ) -> bool {
        let Some(due) = self.due(0, first) else {
            return false;
        };
        let mut state = self.lock();
        if state.waiting.len() + usize::from(state.is_sending) >= MAX_WAITING {
            return false;
        }
        if !state.has_thread {
            let resender = Arc::clone(self);
            state.has_thread = thread::Builder::new()
                .name("custd-errors".to_owned())
                .spawn(move || resender.run())
                .is_ok();
            if !state.has_thread {
                return false;
            }
        }
        state.waiting.push(Waiting {
            send: Arc::new(send),
            due,
            resends: 0,
        });
        self.changed.notify_all();
        true
    }

    fn lock(&self) -> MutexGuard<'_, State> {
        self.state.lock().unwrap_or_else(PoisonError::into_inner)
    }

    fn due(&self, resends: usize, answer: SendAnswer) -> Option<Instant> {
        let mut random = [0_u8; 1];
        let chance = SystemRandom::new()
            .fill(&mut random)
            .map_or(0.0, |()| f64::from(random[0]) / f64::from(u8::MAX));
        Some(Instant::now() + resend_wait(&self.waits, resends, answer, chance)?)
    }

    fn run(&self) {
        while let Some(mut report) = self.next() {
            let answer = (report.send)();
            report.resends += 1;
            let due = self.due(report.resends, answer);
            let mut state = self.lock();
            state.is_sending = false;
            if let Some(due) = due {
                state.waiting.push(Waiting { due, ..report });
            }
        }
    }

    /// Waits for the report that is due first. `None` ends the thread, because nothing waits.
    fn next(&self) -> Option<Waiting> {
        let mut state = self.lock();
        loop {
            let first = (0..state.waiting.len()).min_by_key(|&index| state.waiting[index].due);
            let Some(first) = first else {
                state.has_thread = false;
                return None;
            };
            let wait = state.waiting[first]
                .due
                .saturating_duration_since(Instant::now());
            if wait.is_zero() {
                state.is_sending = true;
                return Some(state.waiting.swap_remove(first));
            }
            state = self
                .changed
                .wait_timeout(state, wait)
                .unwrap_or_else(PoisonError::into_inner)
                .0;
        }
    }
}

#[cfg(test)]
mod tests {
    use std::sync::atomic::{AtomicUsize, Ordering};
    use std::sync::mpsc::channel;

    use serde_json::Value;

    use super::*;

    const SHORT: Duration = Duration::from_millis(5);
    const LONG: Duration = Duration::from_secs(5);
    const NO_ANSWER: SendAnswer = SendAnswer {
        status: None,
        retry_after: Duration::ZERO,
    };

    fn rule() -> Value {
        serde_json::from_str(include_str!("../../contract-fixtures/error-resend.json")).unwrap()
    }

    #[test]
    fn the_shared_rule() {
        let rule = rule();
        assert_eq!(rule["maxWaiting"], MAX_WAITING);
        for case in rule["cases"].as_array().unwrap() {
            let resends = usize::try_from(case["resends"].as_u64().unwrap()).unwrap();
            let answer = case["status"].as_u64().map_or(NO_ANSWER, |status| {
                SendAnswer::new(u16::try_from(status).unwrap(), case["retryAfter"].as_str())
            });
            for chance in [0.0, 1.0] {
                let wait = resend_wait(&WAITS, resends, answer, chance);
                let expected = case["waitSeconds"]
                    .as_f64()
                    .map(|seconds| Duration::from_secs_f64(seconds * (1.0 + JITTER * chance)));
                assert_eq!(wait, expected, "{case}");
            }
        }
        let endless = SendAnswer::new(503, Some("99999999999999999999999"));
        assert_eq!(resend_wait(&WAITS, 0, endless, 0.0), None);
    }

    #[test]
    fn sends_until_custd_has_the_report_and_gives_up_after_the_last_try() {
        for (accepted_at, expected) in [(2, 2), (usize::MAX, WAITS.len())] {
            let resender = ErrorResender::new([SHORT; 3]);
            let tries = Arc::new(AtomicUsize::new(0));
            let (tried, wait_for_try) = channel();
            let counter = tries.clone();
            assert!(resender.offer(NO_ANSWER, move || {
                let number = counter.fetch_add(1, Ordering::SeqCst) + 1;
                tried.send(()).unwrap();
                if number == accepted_at {
                    SendAnswer::new(200, None)
                } else {
                    NO_ANSWER
                }
            }));
            for _ in 0..expected {
                wait_for_try.recv_timeout(LONG).unwrap();
            }
            // The sender goes away with the report, so this ends when no try is left.
            assert!(wait_for_try.recv_timeout(LONG).is_err());
            assert_eq!(tries.load(Ordering::SeqCst), expected);
        }
    }

    #[test]
    fn a_bounded_number_of_reports_wait() {
        let resender = ErrorResender::new([LONG; 3]);
        let taken = (0..=MAX_WAITING)
            .filter(|_| resender.offer(NO_ANSWER, || NO_ANSWER))
            .count();
        assert_eq!(taken, MAX_WAITING);
        assert!(!resender.offer(SendAnswer::new(400, None), || NO_ANSWER));
    }
}

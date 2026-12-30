//! Watching what a hosted app or a client's own system uses right now.

use std::sync::{Arc, Condvar, Mutex, MutexGuard, PoisonError};
use std::time::{Duration, SystemTime};

use crate::ResourceUsageLive;
#[cfg(feature = "telemetry")]
use crate::TelemetrySystemLive;
use crate::error::Error;
use crate::rfc3339::parse_rfc3339;

/// Keeps an answer without a usable interval from becoming a tight loop.
const MIN_INTERVAL: Duration = Duration::from_secs(5);
/// The wait after a read that failed before any reading arrived.
const FIRST_INTERVAL: Duration = Duration::from_secs(15);
/// Gives a sample time to arrive before it is asked for.
const SETTLE: Duration = Duration::from_millis(500);

/// A live reading of a hosted app, or of one of a client's own systems.
pub trait ResourceUsageReading {
    /// What is used right now, and when the next sample is due.
    fn usage(&self) -> &ResourceUsageLive;
}

impl ResourceUsageReading for ResourceUsageLive {
    fn usage(&self) -> &ResourceUsageLive {
        self
    }
}

#[cfg(feature = "telemetry")]
impl ResourceUsageReading for TelemetrySystemLive {
    fn usage(&self) -> &ResourceUsageLive {
        &self.usage
    }
}

/// Reads live usage now and again each time a new sample is due, until the loop is left or a
/// [`ResourceUsageStopper`] stops it:
///
/// ```no_run
/// # fn show(_: custd_sdk::ResourceUsageLive) {}
/// # let client = custd_sdk::CustdClient::new("https://api.custd.com", "token");
/// # let environment = custd_sdk::AppHostingEnvironment::default();
/// for live in custd_sdk::watch_resource_usage(|| client.app_hosting_usage_live(&environment, None)) {
///     match live {
///         Ok(live) => show(live),
///         Err(error) => eprintln!("{error}"),
///     }
/// }
/// ```
///
/// To watch one of a client's own systems, read
/// [`get_telemetry_system_live`](crate::CustdClient::get_telemetry_system_live) instead.
///
/// A failed read is handed over as its error; the watch then goes on after one interval, so leave
/// the loop to end it.
pub fn watch_resource_usage<F, T>(read: F) -> ResourceUsageWatch<F>
where
    F: FnMut() -> Result<T, Error>,
    T: ResourceUsageReading,
{
    ResourceUsageWatch {
        read,
        stopper: ResourceUsageStopper::default(),
        interval: FIRST_INTERVAL,
        delay: None,
    }
}

/// Live usage readings, one for each new sample. See [`watch_resource_usage`].
pub struct ResourceUsageWatch<F> {
    read: F,
    stopper: ResourceUsageStopper,
    interval: Duration,
    /// How long to wait before the next read; `None` before the first.
    delay: Option<Duration>,
}

impl<F> ResourceUsageWatch<F> {
    /// A handle that ends this watch from another thread.
    pub fn stopper(&self) -> ResourceUsageStopper {
        self.stopper.clone()
    }
}

impl<F, T> Iterator for ResourceUsageWatch<F>
where
    F: FnMut() -> Result<T, Error>,
    T: ResourceUsageReading,
{
    type Item = Result<T, Error>;

    fn next(&mut self) -> Option<Self::Item> {
        if self.stopper.wait(self.delay.unwrap_or_default()) {
            return None;
        }
        let reading = (self.read)();
        self.delay = Some(match &reading {
            Ok(reading) => {
                self.interval = interval(reading.usage());
                delay(reading.usage(), SystemTime::now())
            }
            Err(_) => self.interval,
        });
        Some(reading)
    }
}

/// Ends a [`ResourceUsageWatch`] at once, also while it waits for the next sample.
#[derive(Debug, Clone, Default)]
pub struct ResourceUsageStopper(Arc<(Mutex<bool>, Condvar)>);

impl ResourceUsageStopper {
    /// Ends the watch. A read in flight still finishes and is handed over.
    pub fn stop(&self) {
        *self.stopped() = true;
        self.0.1.notify_all();
    }

    /// Waits, and answers whether the watch was stopped.
    fn wait(&self, delay: Duration) -> bool {
        let (stopped, _) = self
            .0
            .1
            .wait_timeout_while(self.stopped(), delay, |stopped| !*stopped)
            .unwrap_or_else(PoisonError::into_inner);
        *stopped
    }

    fn stopped(&self) -> MutexGuard<'_, bool> {
        self.0.0.lock().unwrap_or_else(PoisonError::into_inner)
    }
}

/// The time until the next sample, or one interval when the clocks disagree.
fn delay(live: &ResourceUsageLive, now: SystemTime) -> Duration {
    let interval = interval(live);
    parse_rfc3339(&live.next_sample_at)
        .and_then(|next| next.duration_since(now).ok())
        .filter(|wait| !wait.is_zero() && *wait <= interval)
        .map_or(interval, |wait| wait + SETTLE)
}

fn interval(live: &ResourceUsageLive) -> Duration {
    Duration::from_secs(u64::try_from(live.interval_seconds).unwrap_or_default()).max(MIN_INTERVAL)
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn live(next_sample_at: &str, interval_seconds: i64) -> ResourceUsageLive {
        serde_json::from_value(json!({
            "source": "own_system", "state": "measured", "nextSampleAt": next_sample_at,
            "intervalSeconds": interval_seconds, "parts": [], "recent": [],
            "total": {
                "key": "total", "label": "Total", "kind": "total", "state": "measured",
                "current": {"time": "2026-12-25T10:00:00Z"}, "limits": {},
            },
        }))
        .unwrap()
    }

    #[test]
    fn the_wait_follows_the_next_sample_and_is_never_a_tight_loop() {
        let now = parse_rfc3339("2026-12-25T10:00:00Z").unwrap();
        for (name, next_sample_at, interval_seconds, want) in [
            (
                "waits for the next sample",
                "2026-12-25T10:00:09Z",
                15,
                9_500,
            ),
            (
                "a sample time that passed",
                "2026-12-25T09:00:00Z",
                15,
                15_000,
            ),
            (
                "a sample time too far ahead",
                "2026-12-25T11:00:00Z",
                15,
                15_000,
            ),
            ("an unreadable sample time", "", 15, 15_000),
            ("no interval", "2026-12-25T10:00:00Z", 0, 5_000),
            ("a negative interval", "", -1, 5_000),
        ] {
            assert_eq!(
                delay(&live(next_sample_at, interval_seconds), now),
                Duration::from_millis(want),
                "{name}"
            );
        }
    }

    #[test]
    fn an_own_system_is_followed_by_its_usage() {
        let system: TelemetrySystemLive = serde_json::from_value(json!({
            "system": {
                "id": "system-1", "kind": "host", "name": "web-1", "state": "measured",
                "lastSeenAt": "2026-12-25T10:00:00Z",
            },
            "usage": live("", 30),
        }))
        .unwrap();
        let mut watch = watch_resource_usage(move || Ok(system.clone()));
        assert_eq!(watch.next().unwrap().unwrap().system.name, "web-1");
        assert_eq!(watch.delay, Some(Duration::from_secs(30)));
    }

    #[test]
    fn a_failed_read_waits_one_interval() {
        let mut answers = vec![Err(Error::Transport("down".into())), Ok(live("", 30))];
        let mut watch = watch_resource_usage(move || answers.pop().unwrap());
        assert!(watch.next().unwrap().is_ok());
        assert_eq!(watch.delay, Some(Duration::from_secs(30)));
        watch.delay = None;
        assert!(watch.next().unwrap().is_err());
        assert_eq!(watch.delay, Some(Duration::from_secs(30)));
    }
}

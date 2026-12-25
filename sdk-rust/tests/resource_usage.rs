//! Watching live usage: a stop ends it at once and a failed read is handed over.

use std::sync::mpsc;
use std::time::{Duration, Instant};

use custd_sdk::{Error, ResourceUsageLive, watch_resource_usage};
use serde_json::json;

fn live(next_sample_at: &str) -> ResourceUsageLive {
    serde_json::from_value(json!({
        "source": "own_system", "state": "measured", "nextSampleAt": next_sample_at,
        "intervalSeconds": 10, "parts": null, "recent": null,
        "total": {
            "key": "total", "label": "Total", "kind": "total", "state": "measured",
            "current": {"time": "2026-12-25T10:00:00Z"}, "limits": {},
        },
    }))
    .unwrap()
}

#[test]
fn a_stopped_watch_ends_at_once_even_while_it_waits() {
    let mut watch = watch_resource_usage(|| Ok(live("")));
    let stop = watch.stopper();
    let (waiting, started) = mpsc::channel();
    let reader = std::thread::spawn(move || {
        assert!(watch.next().unwrap().is_ok());
        waiting.send(()).unwrap();
        watch.next().is_none()
    });
    started.recv().unwrap();
    let stopped_at = Instant::now();
    stop.stop();
    assert!(reader.join().unwrap());
    assert!(stopped_at.elapsed() < Duration::from_secs(5));
}

#[test]
fn a_failed_read_is_handed_over() {
    let mut watch = watch_resource_usage(|| {
        Err::<ResourceUsageLive, _>(Error::InvalidInput("hosting unavailable".into()))
    });
    let error = watch.next().unwrap().unwrap_err();
    assert!(error.to_string().contains("hosting unavailable"));
}

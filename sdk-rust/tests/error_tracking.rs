mod support;

use std::io::{BufRead, BufReader, Write};
use std::net::TcpListener;
use std::sync::{Arc, Barrier, Mutex};
use std::thread;
use std::time::Duration;

use custd_sdk::{
    CustdClient, Error, ErrorCaptureEvent, ErrorCaptureFrame, ErrorCaptureMode,
    ErrorIssueListQuery, ErrorIssueListResponse, SiteCollector, hash_user_key, scrub_error_message,
};
use serde_json::Value;
use support::{FakeServer, answer};

const WRITE_KEY: &str = "site_pk_kkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkk";

fn base_event() -> ErrorCaptureEvent {
    ErrorCaptureEvent {
        event_id: None,
        exception_type: "RuntimeError".to_owned(),
        frames: vec![ErrorCaptureFrame {
            filename: "main.rs".to_owned(),
            lineno: 12,
            colno: None,
        }],
        mode: ErrorCaptureMode::Handled,
        environment: "production".to_owned(),
        release: None,
        correlation_id: None,
        message: None,
        user_key_hash: None,
    }
}

fn envelope_payload(raw: &str) -> Value {
    let lines: Vec<&str> = raw.split('\n').collect();
    assert_eq!(lines.len(), 3, "expected 3-line envelope");
    serde_json::from_str(lines[2]).unwrap()
}

#[test]
fn burst_of_20_succeeds_21st_limited_and_refills_over_time() {
    let answers = (0..22).map(|_| answer(202, "{}")).collect();
    let server = FakeServer::start(answers);
    let clock_ms = Arc::new(Mutex::new(Duration::from_secs(10)));
    let clock = Arc::clone(&clock_ms);
    let collector = SiteCollector::new(&server.base_url, WRITE_KEY, "https://app.example")
        .unwrap()
        .with_capture_limits(20, Arc::new(move || *clock.lock().unwrap()));

    for _ in 0..20 {
        collector.capture_error(&base_event()).unwrap();
    }
    let limited = collector.capture_error(&base_event()).unwrap_err();
    assert!(matches!(limited, Error::RateLimited(_)), "{limited}");

    // 20/min = 1 token every 3s
    *clock_ms.lock().unwrap() += Duration::from_secs(3);
    collector.capture_error(&base_event()).unwrap();
    let limited_again = collector.capture_error(&base_event()).unwrap_err();
    assert!(
        matches!(limited_again, Error::RateLimited(_)),
        "{limited_again}"
    );
}

#[test]
fn concurrency_cap_of_4_enforced() {
    let listener = TcpListener::bind("127.0.0.1:0").unwrap();
    let base_url = format!("http://{}", listener.local_addr().unwrap());
    let all_arrived = Arc::new(Barrier::new(5)); // 4 server handlers + main thread
    let release = Arc::new(Barrier::new(5)); // 4 server handlers + main thread
    let active = Arc::new(Mutex::new(0usize));
    let peak = Arc::new(Mutex::new(0usize));

    let server_arrived = Arc::clone(&all_arrived);
    let server_release = Arc::clone(&release);
    let server_active = Arc::clone(&active);
    let server_peak = Arc::clone(&peak);
    let server_thread = thread::spawn(move || {
        let mut handlers = Vec::new();
        for i in 0..5 {
            let (mut stream, _) = listener.accept().unwrap();
            let arrived = Arc::clone(&server_arrived);
            let rel = Arc::clone(&server_release);
            let act = Arc::clone(&server_active);
            let pk = Arc::clone(&server_peak);
            handlers.push(thread::spawn(move || {
                let mut reader = BufReader::new(stream.try_clone().unwrap());
                let mut line = String::new();
                while reader.read_line(&mut line).unwrap() > 0 {
                    if line == "\r\n" || line == "\n" {
                        break;
                    }
                    line.clear();
                }
                if i < 4 {
                    {
                        let mut a = act.lock().unwrap();
                        *a += 1;
                        let mut p = pk.lock().unwrap();
                        if *a > *p {
                            *p = *a;
                        }
                    }
                    arrived.wait();
                    rel.wait();
                    *act.lock().unwrap() -= 1;
                }
                stream
                    .write_all(b"HTTP/1.1 202 Accepted\r\nContent-Length: 2\r\nConnection: close\r\n\r\n{}")
                    .unwrap();
            }));
        }
        for h in handlers {
            h.join().unwrap();
        }
    });

    let collector = SiteCollector::new(&base_url, WRITE_KEY, "https://app.example").unwrap();
    let workers: Vec<_> = (0..4)
        .map(|_| {
            let c = collector.clone();
            thread::spawn(move || c.capture_error(&base_event()))
        })
        .collect();

    all_arrived.wait();
    let fifth = collector.capture_error(&base_event()).unwrap_err();
    assert!(matches!(fifth, Error::RateLimited(_)), "{fifth}");
    release.wait();

    for w in workers {
        w.join().unwrap().unwrap();
    }
    assert_eq!(*peak.lock().unwrap(), 4);
    collector.capture_error(&base_event()).unwrap();
    server_thread.join().unwrap();
}

#[test]
fn message_excluded_by_default_and_scrubbed_when_opted_in() {
    let server = FakeServer::start(vec![answer(202, "{}"), answer(202, "{}")]);
    let default_collector =
        SiteCollector::new(&server.base_url, WRITE_KEY, "https://app.example").unwrap();
    let mut event = base_event();
    event.message = Some("failed for alice@example.com".to_owned());
    default_collector.capture_error(&event).unwrap();
    let first = server.next();
    assert_eq!(first.method, "POST");
    assert_eq!(first.header("content-type"), Some("text/plain"));
    assert!(envelope_payload(&first.body).get("message").is_none());
    assert!(!first.body.contains("alice@example.com"));

    let opt_in = default_collector.clone().with_include_error_message(true);
    let secret_key = format!("site_pk_{}", "z".repeat(40));
    event.message = Some(format!(
        "user alice@example.com auth Bearer eyJhbGciOiJIUzI1NiJ9.abc.def key {secret_key} api_key=my_secret_123 order 12345678 code 1234567"
    ));
    opt_in.capture_error(&event).unwrap();
    let second = server.next();
    let msg = envelope_payload(&second.body)["message"]
        .as_str()
        .unwrap()
        .to_owned();
    assert!(msg.contains("[email]"), "{msg}");
    assert!(msg.contains("[redacted]"), "{msg}");
    assert!(msg.contains("[number]"), "{msg}");
    assert!(msg.contains("1234567"), "{msg}");
    assert!(!msg.contains("alice@example.com"), "{msg}");
    assert!(!msg.contains("eyJhbGciOiJIUzI1NiJ9"), "{msg}");
    assert!(!msg.contains(&secret_key), "{msg}");
    assert!(!msg.contains("my_secret_123"), "{msg}");
    assert!(!msg.contains("12345678"), "{msg}");

    assert_eq!(scrub_error_message(&"é".repeat(2000)).chars().count(), 1024);
}

#[test]
fn user_key_hash_validates_and_maps_to_user_id() {
    let expected = "fcdec6df4d44dbc637c7c5b58efface52a7f8a88535423430255be0bb89bedd8";
    assert_eq!(hash_user_key("user-123"), expected);

    let server = FakeServer::start(vec![answer(202, "{}")]);
    let collector = SiteCollector::new(&server.base_url, WRITE_KEY, "https://app.example").unwrap();
    let mut event = base_event();
    event.user_key_hash = Some(hash_user_key("alice@example.com"));
    collector.capture_error(&event).unwrap();
    let req = server.next();
    let payload = envelope_payload(&req.body);
    assert_eq!(
        payload["user"]["id"].as_str(),
        Some(hash_user_key("alice@example.com").as_str())
    );
    assert!(!req.body.contains("alice@example.com"));

    for bad in [
        "alice@example.com".to_owned(),
        expected.to_uppercase(),
        expected[..63].to_owned(),
    ] {
        event.user_key_hash = Some(bad);
        let err = collector.capture_error(&event).unwrap_err();
        assert!(matches!(err, Error::InvalidInput(_)), "{err}");
    }
}

#[test]
fn list_error_issues_query_sends_app_environment_id_and_decodes_app_fields() {
    let body = r#"{
        "issues": [
            {
                "culprit": "main.rs:12",
                "environments": ["production"],
                "eventCount": 3,
                "exceptionType": "RuntimeError",
                "fingerprint": "fp-1",
                "firstRelease": "1.0.0",
                "firstSeenAt": "2026-12-20T00:00:00Z",
                "lastRelease": "1.0.1",
                "lastSeenAt": "2026-12-20T01:00:00Z",
                "platform": "rust",
                "siteName": "Acme",
                "siteUuid": "s-1",
                "state": "open",
                "title": "RuntimeError",
                "uuid": "i-1",
                "appEnvironmentId": "env-123",
                "appName": "Billing",
                "environmentName": "production",
                "affectedUsers": 7
            },
            {
                "culprit": "main.rs:12",
                "environments": ["production"],
                "eventCount": 1,
                "exceptionType": "RuntimeError",
                "fingerprint": "fp-2",
                "firstRelease": "1.0.0",
                "firstSeenAt": "2026-12-20T00:00:00Z",
                "lastRelease": "1.0.0",
                "lastSeenAt": "2026-12-20T00:00:00Z",
                "platform": "rust",
                "siteName": "Acme",
                "siteUuid": "s-1",
                "state": "open",
                "title": "RuntimeError",
                "uuid": "i-2"
            },
            {
                "culprit": "main.rs:12",
                "environments": ["production"],
                "eventCount": 1,
                "exceptionType": "RuntimeError",
                "fingerprint": "fp-3",
                "firstRelease": "1.0.0",
                "firstSeenAt": "2026-12-20T00:00:00Z",
                "lastRelease": "1.0.0",
                "lastSeenAt": "2026-12-20T00:00:00Z",
                "platform": "rust",
                "siteName": "Acme",
                "siteUuid": "s-1",
                "state": "open",
                "title": "RuntimeError",
                "uuid": "i-3",
                "appEnvironmentId": null,
                "appName": null,
                "environmentName": null,
                "affectedUsers": null
            }
        ],
        "openCount": 3
    }"#;
    let server = FakeServer::start(vec![answer(200, body)]);
    let client = CustdClient::new(&server.base_url, "tok");
    let query = ErrorIssueListQuery {
        app_environment_id: Some("env-123".to_owned()),
        ..Default::default()
    };

    let listed: ErrorIssueListResponse = client.list_error_issues_query(&query, None).unwrap();
    let req = server.next();
    assert_eq!(req.method, "GET");
    assert_eq!(req.target, "/api/v1/error-issues?appEnvironmentId=env-123");
    assert_eq!(
        listed.issues[0].app_environment_id.as_deref(),
        Some("env-123")
    );
    assert_eq!(listed.issues[0].app_name.as_deref(), Some("Billing"));
    assert_eq!(
        listed.issues[0].environment_name.as_deref(),
        Some("production")
    );
    assert_eq!(listed.issues[0].affected_users, Some(7));
    assert_eq!(listed.issues[1].app_environment_id, None);
    assert_eq!(listed.issues[2].app_environment_id, None);
    assert_eq!(listed.issues[2].affected_users, None);
}

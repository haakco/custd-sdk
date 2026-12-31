use std::io::{BufRead, BufReader, Write};
use std::net::TcpListener;
use std::sync::{Arc, Barrier, Mutex};
use std::thread;
use std::time::Duration;

use crate::support::{FakeServer, answer};
use custd_sdk::{
    CustdClient, Error, ErrorCaptureEvent, ErrorCaptureFrame, ErrorCaptureMode, ErrorIssueEvent,
    ErrorIssueExportFormat, ErrorIssueExportRequest, ErrorIssueExportStatus, ErrorIssueListQuery,
    ErrorIssueListResponse, ErrorMessageCaptureRequest, ErrorSourceMapUploadRequest,
    MobileErrorIntakeRequest, MobileErrorKeyCreateRequest, MobileErrorKeyEnabledRequest,
    MobileErrorKeyRotateRequest, ReleaseCommitRequest, ServerErrorSiteEnabledRequest,
    SiteAlertDestinationRequest, SiteAppEnvironmentLinkRequest, SiteCollector, hash_user_key,
    scrub_error_message,
};
use serde_json::{Value, json};

const WRITE_KEY: &str = "site_pk_kkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkk";

fn base_event() -> ErrorCaptureEvent {
    ErrorCaptureEvent {
        event_id: None,
        exception_type: "RuntimeError".to_owned(),
        frames: vec![ErrorCaptureFrame {
            filename: "main.rs".to_owned(),
            lineno: 12,
            ..Default::default()
        }],
        mode: ErrorCaptureMode::Handled,
        environment: "production".to_owned(),
        release: None,
        correlation_id: None,
        message: None,
        user_key_hash: None,
        trace_id: None,
        span_id: None,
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
fn an_error_carries_the_trace_it_happened_in() {
    let server = FakeServer::start(vec![answer(202, "{}"), answer(202, "{}")]);
    let collector = SiteCollector::new(&server.base_url, WRITE_KEY, "https://app.example").unwrap();
    let trace_id = "0123456789abcdef".repeat(2);
    for sent in [trace_id.as_str(), "user@example.test"] {
        let mut event = base_event();
        event.trace_id = Some(sent.to_owned());
        event.span_id = Some("0123456789abcdef".to_owned());
        collector.capture_error(&event).unwrap();
    }

    assert_eq!(
        envelope_payload(&server.next().body)["contexts"],
        json!({"trace": {"trace_id": trace_id, "span_id": "0123456789abcdef"}})
    );
    assert_eq!(envelope_payload(&server.next().body).get("contexts"), None);
}

#[test]
fn a_frame_sends_its_function_and_own_code_mark_only_when_set() {
    let server = FakeServer::start(vec![answer(202, "{}")]);
    let collector = SiteCollector::new(&server.base_url, WRITE_KEY, "https://app.example").unwrap();
    let mut event = base_event();
    event.frames.push(ErrorCaptureFrame {
        filename: "src/store.rs".to_owned(),
        lineno: 7,
        colno: None,
        function: Some("Store::pay".to_owned()),
        in_app: Some(true),
    });
    collector.capture_error(&event).unwrap();

    let payload = envelope_payload(&server.next().body);
    assert_eq!(
        payload["exception"]["values"][0]["stacktrace"]["frames"],
        json!([
            {"filename": "main.rs", "lineno": 12},
            {"filename": "src/store.rs", "lineno": 7, "function": "Store::pay", "in_app": true},
        ])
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
    let payload = envelope_payload(&second.body);
    let msg = payload["message"].as_str().unwrap().to_owned();
    assert_eq!(payload["exception"]["values"][0]["value"], msg.as_str());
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

fn redaction_fixture() -> Value {
    serde_json::from_str(include_str!(
        "../../contract-fixtures/error-message-redaction.json"
    ))
    .unwrap()
}

#[test]
fn scrubs_the_shared_examples_and_keeps_diagnostic_text() {
    let fixture = redaction_fixture();
    for example in fixture["redacted"].as_array().unwrap() {
        let expected = example["expected"].as_str().unwrap();
        assert_eq!(
            scrub_error_message(example["input"].as_str().unwrap()),
            expected
        );
        assert_eq!(scrub_error_message(expected), expected);
    }
    for example in fixture["secrets"].as_array().unwrap() {
        let scrubbed = scrub_error_message(example["input"].as_str().unwrap());
        assert!(
            !scrubbed.contains(example["absent"].as_str().unwrap()),
            "{scrubbed}"
        );
    }
    for text in fixture["unchanged"].as_array().unwrap() {
        let text = text.as_str().unwrap();
        assert_eq!(scrub_error_message(text), text);
    }
}

#[test]
fn scrubbing_stays_fast_on_hostile_messages() {
    let started = std::time::Instant::now();
    for seed in redaction_fixture()["hostileSeeds"].as_array().unwrap() {
        let hostile = format!("start {}", seed.as_str().unwrap().repeat(100_000));
        assert!(scrub_error_message(&hostile).starts_with("start"));
    }
    assert!(started.elapsed() < Duration::from_secs(10));
}

#[test]
fn user_key_hash_validates_and_maps_to_user_id() {
    let expected = "fcdec6df4d44dbc637c7c5b58efface52a7f8a88535423430255be0bb89bedd8";
    assert_eq!(hash_user_key("user-123"), expected);
    assert_eq!(
        hash_user_key("  alice@example.test  "),
        hash_user_key("alice@example.test")
    );
    assert_eq!(
        hash_user_key("abc"),
        "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
    );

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
fn a_report_that_custd_could_not_take_is_sent_again_unchanged() {
    let server = FakeServer::start(vec![answer(503, "{}"), answer(200, "{}")]);
    let collector = SiteCollector::new(&server.base_url, WRITE_KEY, "https://app.example").unwrap();
    let error = collector.capture_error(&base_event()).unwrap_err();
    assert!(matches!(error, Error::Api(_)), "{error}");
    assert_eq!(server.next().body, server.next().body);
}

#[test]
fn list_error_issues_sends_app_environment_id_and_decodes_app_fields() {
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

    let listed: ErrorIssueListResponse = client.list_error_issues(&query, None).unwrap();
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

#[test]
fn f4_error_tracking_routes_encode_and_decode() {
    let site_json = r#"{
        "allowedEnvironments": ["production"],
        "allowedOrigins": ["https://app.example"],
        "captureErrorMessages": true,
        "companySlug": "acme",
        "enabled": true,
        "environment": "production",
        "identityMode": "cookieless",
        "linkedAppEnvironmentId": "env-1",
        "linkedAppName": "Billing",
        "linkedEnvironmentName": "Production",
        "managedByCustd": true,
        "name": "Billing server",
        "rateLimitPerMinute": 60,
        "retentionDays": 30,
        "sendDefaultPii": false,
        "siteUuid": "site-1"
    }"#;
    let export_json = r#"{
        "appEnvironmentId": "env-1",
        "createdAt": "2026-12-20T00:00:00Z",
        "format": "csv",
        "issueCount": 4,
        "status": "completed",
        "uuid": "exp-1"
    }"#;
    let source_map_json = r#"{
        "artifactPath": "assets/app.js.map",
        "byteSize": 128,
        "contentSha256": "deadbeef",
        "createdAt": "2026-12-20T00:00:00Z",
        "releaseName": "1.2.3",
        "siteUuid": "site-1",
        "uuid": "sm-1"
    }"#;
    let alert_dest_json = r#"{
        "environmentId": "env-1",
        "recipients": [{"userUuid": "u-1", "name": "Alice", "email": "alice@example.test"}]
    }"#;

    let server = FakeServer::start(vec![
        answer(200, site_json),
        answer(
            200,
            r#"{"suggestions":[{"siteUuid":"site-1","siteName":"Web","environment":"production","candidates":[{"environmentId":"env-1","appSlug":"billing","appName":"Billing","environmentSlug":"prod","environmentName":"Production","reason":"origin","score":90}]}]}"#,
        ),
        answer(200, site_json),
        answer(
            200,
            &format!(
                r#"{{"created":true,"site":{site_json},"writeKey":"site_pk_new","synced":true}}"#
            ),
        ),
        answer(200, r#"{"writeKey":"site_pk_rotated","synced":false}"#),
        answer(200, site_json),
        answer(200, alert_dest_json),
        answer(200, alert_dest_json),
        answer(200, r#"{"updatedCount":2}"#),
        answer(
            200,
            &format!(r#"{{"sourceMaps":[{source_map_json}],"truncated":true}}"#),
        ),
        answer(200, source_map_json),
        crate::support::Answer {
            status: 204,
            headers: vec![],
            body: String::new(),
        },
        answer(200, r#"{"deletedCount":3}"#),
        answer(
            200,
            r#"{"commitSha":"abc123","releaseName":"1.2.3","repository":"haakco/app","updatedAt":"2026-12-20T00:00:00Z"}"#,
        ),
        answer(200, &format!(r#"{{"exports":[{export_json}]}}"#)),
        answer(200, export_json),
        answer(200, export_json),
        crate::support::Answer {
            status: 200,
            headers: vec![("Content-Type", "text/csv; charset=utf-8")],
            body: "uuid,title\ni-1,Boom\n".to_owned(),
        },
    ]);

    let client = CustdClient::new(&server.base_url, "tok");

    let linked = client
        .set_site_app_environment(
            "site-1",
            &SiteAppEnvironmentLinkRequest {
                environment_id: None,
            },
            Some("acme"),
        )
        .unwrap();
    assert!(linked.capture_error_messages);
    assert!(linked.managed_by_custd);
    assert!(!linked.send_default_pii);
    assert_eq!(linked.linked_app_environment_id.as_deref(), Some("env-1"));
    let req = server.next();
    assert_eq!(req.method, "PUT");
    assert_eq!(
        req.target,
        "/api/v1/sites/site-1/app-environment?companySlug=acme"
    );
    assert_eq!(
        serde_json::from_str::<Value>(&req.body).unwrap(),
        json!({"environmentId": null})
    );

    let suggestions = client.list_site_app_link_suggestions(Some("acme")).unwrap();
    assert_eq!(suggestions.suggestions[0].candidates[0].score, 90);
    let req = server.next();
    assert_eq!(req.method, "GET");
    assert_eq!(
        req.target,
        "/api/v1/sites/app-link-suggestions?companySlug=acme"
    );

    let captured = client
        .set_site_error_message_capture(
            "site-1",
            &ErrorMessageCaptureRequest { enabled: true },
            Some("acme"),
        )
        .unwrap();
    assert!(captured.capture_error_messages);
    let req = server.next();
    assert_eq!(req.method, "PUT");
    assert_eq!(
        req.target,
        "/api/v1/sites/site-1/error-message-capture?companySlug=acme"
    );
    assert_eq!(
        serde_json::from_str::<Value>(&req.body).unwrap(),
        json!({"enabled": true})
    );

    let ensured = client
        .ensure_environment_server_error_site("env-1", Some("acme"))
        .unwrap();
    assert!(ensured.created);
    assert_eq!(ensured.write_key.as_deref(), Some("site_pk_new"));
    let req = server.next();
    assert_eq!(req.method, "POST");
    assert_eq!(
        req.target,
        "/api/v1/admin/environments/env-1/server-error-site?companySlug=acme"
    );

    let rotated = client
        .rotate_environment_server_error_site_key("env-1", Some("acme"))
        .unwrap();
    assert_eq!(rotated.write_key, "site_pk_rotated");
    assert!(!rotated.synced);
    let req = server.next();
    assert_eq!(req.method, "POST");
    assert_eq!(
        req.target,
        "/api/v1/admin/environments/env-1/server-error-site/rotate-key?companySlug=acme"
    );

    let toggled = client
        .set_environment_server_error_site_enabled(
            "env-1",
            &ServerErrorSiteEnabledRequest { enabled: false },
            Some("acme"),
        )
        .unwrap();
    assert_eq!(toggled.site_uuid, "site-1");
    let req = server.next();
    assert_eq!(req.method, "PUT");
    assert_eq!(
        req.target,
        "/api/v1/admin/environments/env-1/server-error-site/enabled?companySlug=acme"
    );
    assert_eq!(
        serde_json::from_str::<Value>(&req.body).unwrap(),
        json!({"enabled": false})
    );

    let recipients = client
        .get_environment_alert_recipients("env-1", Some("acme"))
        .unwrap();
    assert_eq!(recipients.recipients[0].user_uuid, "u-1");
    let req = server.next();
    assert_eq!(req.method, "GET");
    assert_eq!(
        req.target,
        "/api/v1/admin/environments/env-1/alert-recipients?companySlug=acme"
    );

    let updated_recipients = client
        .set_environment_alert_recipients(
            "env-1",
            &SiteAlertDestinationRequest {
                member_uuids: vec![],
            },
            Some("acme"),
        )
        .unwrap();
    assert_eq!(updated_recipients.environment_id, "env-1");
    let req = server.next();
    assert_eq!(req.method, "PUT");
    assert_eq!(
        req.target,
        "/api/v1/admin/environments/env-1/alert-recipients?companySlug=acme"
    );
    assert_eq!(
        serde_json::from_str::<Value>(&req.body).unwrap(),
        json!({"memberUuids": []})
    );

    let env_capture = client
        .set_environment_error_message_capture(
            "env-1",
            &ErrorMessageCaptureRequest { enabled: true },
            Some("acme"),
        )
        .unwrap();
    assert_eq!(env_capture.updated_count, 2);
    let req = server.next();
    assert_eq!(req.method, "PUT");
    assert_eq!(
        req.target,
        "/api/v1/admin/environments/env-1/error-message-capture?companySlug=acme"
    );

    let maps = client
        .list_error_source_maps(Some("site-1"), Some("1.2.3"), Some("acme"))
        .unwrap();
    assert_eq!(maps.source_maps[0].uuid, "sm-1");
    let req = server.next();
    assert_eq!(req.method, "GET");
    assert_eq!(
        req.target,
        "/api/v1/error-sourcemaps?siteUuid=site-1&releaseName=1.2.3&companySlug=acme"
    );

    let uploaded = client
        .upload_error_source_map(
            &ErrorSourceMapUploadRequest {
                artifact_path: "assets/app.js.map".to_owned(),
                content: "{}".to_owned(),
                release_name: "1.2.3".to_owned(),
                site_uuid: "site-1".to_owned(),
            },
            Some("acme"),
        )
        .unwrap();
    assert_eq!(uploaded.byte_size, 128);
    let req = server.next();
    assert_eq!(req.method, "POST");
    assert_eq!(req.target, "/api/v1/error-sourcemaps?companySlug=acme");
    assert_eq!(
        serde_json::from_str::<Value>(&req.body).unwrap(),
        json!({
            "artifactPath": "assets/app.js.map",
            "content": "{}",
            "releaseName": "1.2.3",
            "siteUuid": "site-1"
        })
    );

    client
        .delete_error_source_map("sm-1", Some("acme"))
        .unwrap();
    let req = server.next();
    assert_eq!(req.method, "DELETE");
    assert_eq!(req.target, "/api/v1/error-sourcemaps/sm-1?companySlug=acme");

    let deleted_release = client
        .delete_error_source_maps_by_release("site-1", "1.2.3", Some("acme"))
        .unwrap();
    assert_eq!(deleted_release.deleted_count, 3);
    let req = server.next();
    assert_eq!(req.method, "DELETE");
    assert_eq!(
        req.target,
        "/api/v1/error-sourcemaps/releases?siteUuid=site-1&releaseName=1.2.3&companySlug=acme"
    );

    let commit = client
        .upsert_release_commit(
            &ReleaseCommitRequest {
                active_until: None,
                commit_sha: "abc123".to_owned(),
                release_name: "1.2.3".to_owned(),
                repository: "haakco/app".to_owned(),
            },
            Some("acme"),
        )
        .unwrap();
    assert_eq!(commit.commit_sha, "abc123");
    let req = server.next();
    assert_eq!(req.method, "POST");
    assert_eq!(req.target, "/api/v1/releases/commits?companySlug=acme");

    let exports = client.list_error_issue_exports(Some("acme")).unwrap();
    assert_eq!(exports.exports[0].status, ErrorIssueExportStatus::Completed);
    let req = server.next();
    assert_eq!(req.method, "GET");
    assert_eq!(req.target, "/api/v1/error-issues/exports?companySlug=acme");

    let created_export = client
        .create_error_issue_export(
            &ErrorIssueExportRequest {
                app_environment_id: Some("env-1".to_owned()),
                format: ErrorIssueExportFormat::Csv,
            },
            Some("acme"),
        )
        .unwrap();
    assert_eq!(created_export.format, ErrorIssueExportFormat::Csv);
    let req = server.next();
    assert_eq!(req.method, "POST");
    assert_eq!(req.target, "/api/v1/error-issues/exports?companySlug=acme");
    assert_eq!(
        serde_json::from_str::<Value>(&req.body).unwrap(),
        json!({"appEnvironmentId": "env-1", "format": "csv"})
    );

    let fetched_export = client
        .get_error_issue_export("exp-1", Some("acme"))
        .unwrap();
    assert_eq!(fetched_export.issue_count, 4);
    let req = server.next();
    assert_eq!(req.method, "GET");
    assert_eq!(
        req.target,
        "/api/v1/error-issues/exports/exp-1?companySlug=acme"
    );

    let downloaded = client
        .download_error_issue_export("exp-1", Some("acme"))
        .unwrap();
    assert_eq!(downloaded.content_type, "text/csv; charset=utf-8");
    assert_eq!(downloaded.bytes, b"uuid,title\ni-1,Boom\n");
    let req = server.next();
    assert_eq!(req.method, "GET");
    assert_eq!(
        req.target,
        "/api/v1/error-issues/exports/exp-1/download?companySlug=acme"
    );
}

#[test]
fn mobile_error_keys_and_server_credential_replace_routes() {
    let key_json = json!({
        "keyUuid": "mk-1",
        "siteUuid": "site-1",
        "name": "iOS App",
        "keyPrefix": "site_mk_abcdef",
        "enabled": true,
        "expiresAt": null,
        "revokedAt": null,
        "createdAt": "2026-12-20T00:00:00Z",
        "updatedAt": "2026-12-20T01:00:00Z"
    });
    let prev_key_json = json!({
        "keyUuid": "mk-0",
        "siteUuid": "site-1",
        "name": "iOS App",
        "keyPrefix": "site_mk_oldkey",
        "enabled": true,
        "expiresAt": "2026-12-21T01:00:00Z",
        "createdAt": "2026-12-19T00:00:00Z",
        "updatedAt": "2026-12-20T01:00:00Z"
    });
    let cred_json = json!({
        "app": "billing",
        "clientId": "srv-new",
        "clientSecret": "sec-rotated",
        "environmentId": "env-1",
        "scope": "apps.audit.write",
        "scopes": ["apps.audit.write"],
        "services": ["support"]
    });
    let server = FakeServer::start(vec![
        answer(
            200,
            &json!({"mobileErrorIntakeEnabled": true, "keys": [key_json]}).to_string(),
        ),
        answer(
            201,
            &json!({"key": key_json, "mobileKey": "site_mk_plaintext_1"}).to_string(),
        ),
        answer(
            200,
            &json!({
                "key": key_json,
                "mobileKey": "site_mk_plaintext_2",
                "previousKey": prev_key_json
            })
            .to_string(),
        ),
        answer(
            200,
            &json!({
                "key": key_json,
                "mobileKey": "site_mk_plaintext_3",
                "previousKey": prev_key_json
            })
            .to_string(),
        ),
        answer(200, &key_json.to_string()),
        crate::support::Answer {
            status: 204,
            headers: vec![],
            body: String::new(),
        },
        answer(200, &json!({"mobileErrorIntakeEnabled": false}).to_string()),
        answer(200, &cred_json.to_string()),
        answer(200, &cred_json.to_string()),
    ]);
    let client = CustdClient::new(&server.base_url, "tok");

    let listed = client
        .list_site_mobile_error_keys("site-1", Some("acme"))
        .unwrap();
    assert!(listed.mobile_error_intake_enabled);
    assert_eq!(listed.keys[0].key_uuid, "mk-1");
    assert_eq!(listed.keys[0].site_uuid, "site-1");
    let req = server.next();
    assert_eq!(req.method, "GET");
    assert_eq!(
        req.target,
        "/api/v1/sites/site-1/mobile-error-keys?companySlug=acme"
    );

    let created = client
        .create_site_mobile_error_key(
            "site-1",
            &MobileErrorKeyCreateRequest {
                name: Some("iOS App".to_owned()),
            },
            Some("acme"),
        )
        .unwrap();
    assert_eq!(created.key.key_uuid, "mk-1");
    assert_eq!(created.key.site_uuid, "site-1");
    assert_eq!(created.mobile_key, "site_mk_plaintext_1");
    let req = server.next();
    assert_eq!(req.method, "POST");
    assert_eq!(
        req.target,
        "/api/v1/sites/site-1/mobile-error-keys?companySlug=acme"
    );
    assert_eq!(
        serde_json::from_str::<Value>(&req.body).unwrap(),
        json!({"name": "iOS App"})
    );

    let rotated_default = client
        .rotate_site_mobile_error_key(
            "site-1",
            "mk-1",
            &MobileErrorKeyRotateRequest::default(),
            Some("acme"),
        )
        .unwrap();
    assert_eq!(rotated_default.mobile_key, "site_mk_plaintext_2");
    assert_eq!(rotated_default.previous_key.key_uuid, "mk-0");
    assert_eq!(
        rotated_default.previous_key.expires_at.as_deref(),
        Some("2026-12-21T01:00:00Z")
    );
    let req = server.next();
    assert_eq!(req.method, "POST");
    assert_eq!(
        req.target,
        "/api/v1/sites/site-1/mobile-error-keys/mk-1/rotate?companySlug=acme"
    );
    assert_eq!(req.body, "{}");

    let rotated_zero = client
        .rotate_site_mobile_error_key(
            "site-1",
            "mk-1",
            &MobileErrorKeyRotateRequest {
                overlap_hours: Some(0),
            },
            None,
        )
        .unwrap();
    assert_eq!(rotated_zero.key.key_uuid, "mk-1");
    let req = server.next();
    assert_eq!(req.method, "POST");
    assert_eq!(
        req.target,
        "/api/v1/sites/site-1/mobile-error-keys/mk-1/rotate"
    );
    assert_eq!(
        serde_json::from_str::<Value>(&req.body).unwrap(),
        json!({"overlapHours": 0})
    );

    let toggled = client
        .set_site_mobile_error_key_enabled(
            "site-1",
            "mk-1",
            &MobileErrorKeyEnabledRequest { enabled: false },
            Some("acme"),
        )
        .unwrap();
    assert_eq!(toggled.key_uuid, "mk-1");
    let req = server.next();
    assert_eq!(req.method, "PUT");
    assert_eq!(
        req.target,
        "/api/v1/sites/site-1/mobile-error-keys/mk-1/enabled?companySlug=acme"
    );
    assert_eq!(
        serde_json::from_str::<Value>(&req.body).unwrap(),
        json!({"enabled": false})
    );

    client
        .revoke_site_mobile_error_key("site-1", "mk-1", Some("acme"))
        .unwrap();
    let req = server.next();
    assert_eq!(req.method, "DELETE");
    assert_eq!(
        req.target,
        "/api/v1/sites/site-1/mobile-error-keys/mk-1?companySlug=acme"
    );

    let intake = client
        .set_site_mobile_error_intake_enabled(
            "site-1",
            &MobileErrorIntakeRequest { enabled: false },
            Some("acme"),
        )
        .unwrap();
    assert!(!intake.mobile_error_intake_enabled);
    let req = server.next();
    assert_eq!(req.method, "PUT");
    assert_eq!(
        req.target,
        "/api/v1/sites/site-1/mobile-error-intake?companySlug=acme"
    );
    assert_eq!(
        serde_json::from_str::<Value>(&req.body).unwrap(),
        json!({"enabled": false})
    );

    let app_replaced = client
        .replace_app_server_credential("billing", "srv-old")
        .unwrap();
    assert_eq!(app_replaced.client_id, "srv-new");
    assert_eq!(app_replaced.client_secret, "sec-rotated");
    assert_eq!(app_replaced.services, vec!["support".to_owned()]);
    let req = server.next();
    assert_eq!(req.method, "POST");
    assert_eq!(
        req.target,
        "/api/v1/admin/apps/billing/server-credentials/srv-old/replace"
    );

    let env_replaced = client
        .replace_environment_server_credential("env-1", "srv-old")
        .unwrap();
    assert_eq!(env_replaced.client_id, "srv-new");
    assert_eq!(env_replaced.environment_id.as_deref(), Some("env-1"));
    let req = server.next();
    assert_eq!(req.method, "POST");
    assert_eq!(
        req.target,
        "/api/v1/admin/environments/env-1/server-credentials/srv-old/replace"
    );
}

#[test]
fn an_issue_event_keeps_the_values_of_its_contexts() {
    let mut event = serde_json::to_value(ErrorIssueEvent::default()).unwrap();
    event["contexts"] = json!({"os": {"name": "iOS", "version": "19.1"}});

    let read: ErrorIssueEvent = serde_json::from_value(event).unwrap();

    assert_eq!(read.contexts["os"]["name"], "iOS");
}

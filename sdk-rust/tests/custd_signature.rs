//! The signature check against the contract every SDK shares.

use std::time::{Duration, SystemTime, UNIX_EPOCH};

use base64::Engine as _;
use base64::engine::general_purpose::STANDARD;
use custd_sdk::{
    CUSTD_JOB_SIGNATURE_HEADER, CUSTD_JOB_SIGNATURE_PREVIOUS_HEADER, DEFAULT_SIGNATURE_TOLERANCE,
    verify_custd_signature_at, verify_custd_signature_with_previous,
    verify_custd_signature_with_previous_at,
};
use ring::hmac;
use serde::Deserialize;

#[derive(Deserialize)]
struct Fixture {
    cases: Vec<Case>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Case {
    name: String,
    secret: String,
    header: String,
    body_base64: String,
    now_unix: u64,
    tolerance_seconds: Option<u64>,
    valid: bool,
}

#[test]
fn checks_the_shared_signature_contract() {
    let fixture: Fixture =
        serde_json::from_str(include_str!("../../contract-fixtures/custd-signature.json"))
            .expect("fixture");
    assert!(!fixture.cases.is_empty());
    for case in fixture.cases {
        let valid = verify_custd_signature_at(
            &case.secret,
            &case.header,
            &STANDARD.decode(&case.body_base64).expect("body"),
            case.tolerance_seconds
                .map_or(DEFAULT_SIGNATURE_TOLERANCE, Duration::from_secs),
            UNIX_EPOCH + Duration::from_secs(case.now_unix),
        );
        assert_eq!(valid, case.valid, "{}", case.name);
    }
}

fn sign(secret: &str, timestamp: u64, body: &[u8]) -> String {
    let ts = timestamp.to_string();
    let payload = [ts.as_bytes(), b".", body].concat();
    let key = hmac::Key::new(hmac::HMAC_SHA256, secret.as_bytes());
    let tag = hmac::sign(&key, &payload);
    let mut hex = String::with_capacity(tag.as_ref().len() * 2);
    for byte in tag.as_ref() {
        hex.push_str(&format!("{byte:02x}"));
    }
    format!("t={timestamp},v1={hex}")
}

#[test]
fn exports_previous_job_signature_header_and_verifies_dual_headers() {
    assert_eq!(CUSTD_JOB_SIGNATURE_HEADER, "X-Custd-Job-Signature");
    assert_eq!(
        CUSTD_JOB_SIGNATURE_PREVIOUS_HEADER,
        "X-Custd-Job-Signature-Previous"
    );

    let now_secs = 1_797_600_000u64;
    let now = UNIX_EPOCH + Duration::from_secs(now_secs);
    let body = br#"{"jobId":"job-42"}"#;
    let old_secret = "jobsec_old";
    let new_secret = "jobsec_new";
    let sig_old = sign(old_secret, now_secs, body);
    let sig_new = sign(new_secret, now_secs, body);
    let sig_unknown = sign("jobsec_unknown", now_secs, body);
    let sig_old_expired = sign(old_secret, now_secs - 301, body);

    // App still configured with only the old secret verifies via X-Custd-Job-Signature-Previous.
    assert!(verify_custd_signature_with_previous_at(
        old_secret,
        None,
        &sig_new,
        Some(&sig_old),
        body,
        DEFAULT_SIGNATURE_TOLERANCE,
        now,
    ));

    // App configured with new + previous secret verifies an in-flight call signed with the old secret.
    assert!(verify_custd_signature_with_previous_at(
        new_secret,
        Some(old_secret),
        &sig_old,
        None,
        body,
        DEFAULT_SIGNATURE_TOLERANCE,
        now,
    ));

    // App configured with both secrets and both headers verifies.
    assert!(verify_custd_signature_with_previous_at(
        new_secret,
        Some(old_secret),
        &sig_new,
        Some(&sig_old),
        body,
        DEFAULT_SIGNATURE_TOLERANCE,
        now,
    ));

    // Empty or malformed primary header still verifies when previous_header is valid.
    assert!(verify_custd_signature_with_previous_at(
        old_secret,
        None,
        "",
        Some(&sig_old),
        body,
        DEFAULT_SIGNATURE_TOLERANCE,
        now,
    ));
    assert!(verify_custd_signature_with_previous_at(
        old_secret,
        None,
        "malformed",
        Some(&sig_old),
        body,
        DEFAULT_SIGNATURE_TOLERANCE,
        now,
    ));

    // Expired previous_header is rejected.
    assert!(!verify_custd_signature_with_previous_at(
        old_secret,
        None,
        &sig_new,
        Some(&sig_old_expired),
        body,
        DEFAULT_SIGNATURE_TOLERANCE,
        now,
    ));

    // Unknown secrets fail closed.
    assert!(!verify_custd_signature_with_previous_at(
        new_secret,
        Some(old_secret),
        &sig_unknown,
        Some(&sig_unknown),
        body,
        DEFAULT_SIGNATURE_TOLERANCE,
        now,
    ));

    // Empty secrets fail closed.
    assert!(!verify_custd_signature_with_previous_at(
        "",
        Some(""),
        &sig_old,
        Some(&sig_old),
        body,
        DEFAULT_SIGNATURE_TOLERANCE,
        now,
    ));

    // Non-empty previous_secret still verifies if primary secret is empty (matches Go/JS/Python/PHP SDKs).
    assert!(verify_custd_signature_with_previous_at(
        "",
        Some(old_secret),
        &sig_old,
        None,
        body,
        DEFAULT_SIGNATURE_TOLERANCE,
        now,
    ));

    // Wall-clock helper accepts a freshly signed previous header.
    let live_now = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .expect("unix time")
        .as_secs();
    let live_old = sign(old_secret, live_now, body);
    let live_new = sign(new_secret, live_now, body);
    assert!(verify_custd_signature_with_previous(
        old_secret,
        None,
        &live_new,
        Some(&live_old),
        body,
    ));
}

//! Checks the signature Custd puts on webhook deliveries and durable job calls.

use std::time::{Duration, SystemTime, UNIX_EPOCH};

use ring::hmac;

/// Carries the signature on a customer webhook delivery.
pub const CUSTD_WEBHOOK_SIGNATURE_HEADER: &str = "X-Custd-Webhook-Signature";
/// Carries the signature on a durable job call to your app.
pub const CUSTD_JOB_SIGNATURE_HEADER: &str = "X-Custd-Job-Signature";
/// Carries the signature made with the previous durable job secret during rotation.
pub const CUSTD_JOB_SIGNATURE_PREVIOUS_HEADER: &str = "X-Custd-Job-Signature-Previous";
/// Carries the signature on a workflow call to your app.
pub const CUSTD_WORKFLOW_SIGNATURE_HEADER: &str = "X-Custd-Workflow-Signature";
/// Carries the signature made with the previous workflow secret for 24 hours after a rotation.
pub const CUSTD_WORKFLOW_SIGNATURE_PREVIOUS_HEADER: &str = "X-Custd-Workflow-Signature-Previous";
/// Carries the signature on an alert or app notification webhook.
pub const CUSTD_NOTIFICATION_SIGNATURE_HEADER: &str = "X-Custd-Signature";
/// Carries the Unix time that the notification signature signs.
pub const CUSTD_NOTIFICATION_TIMESTAMP_HEADER: &str = "X-Custd-Timestamp";
/// How far a signed time may be from now, either way, unless you choose another tolerance.
pub const DEFAULT_SIGNATURE_TOLERANCE: Duration = Duration::from_secs(300);

/// Reports whether Custd signed this body recently. False for anything malformed.
///
/// `secret` is the webhook's signing secret or the environment's job signing secret, `header` the
/// signature header exactly as received, and `body` the raw request body before any JSON parsing.
pub fn verify_custd_signature(secret: &str, header: &str, body: &[u8]) -> bool {
    verify_custd_signature_at(
        secret,
        header,
        body,
        DEFAULT_SIGNATURE_TOLERANCE,
        SystemTime::now(),
    )
}

/// Reports whether Custd signed this body recently using either the primary or previous secret
/// and either the primary or previous signature header. False for anything malformed.
pub fn verify_custd_signature_with_previous(
    secret: &str,
    previous_secret: Option<&str>,
    header: &str,
    previous_header: Option<&str>,
    body: &[u8],
) -> bool {
    verify_custd_signature_with_previous_at(
        secret,
        previous_secret,
        header,
        previous_header,
        body,
        DEFAULT_SIGNATURE_TOLERANCE,
        SystemTime::now(),
    )
}

/// [`verify_custd_signature_with_previous`] with your own tolerance and clock.
pub fn verify_custd_signature_with_previous_at(
    secret: &str,
    previous_secret: Option<&str>,
    header: &str,
    previous_header: Option<&str>,
    body: &[u8],
    tolerance: Duration,
    now: SystemTime,
) -> bool {
    let secrets = [
        (!secret.is_empty()).then_some(secret),
        previous_secret.filter(|s| !s.is_empty()),
    ];
    let headers = [
        (!header.is_empty()).then_some(header),
        previous_header.filter(|h| !h.is_empty()),
    ];
    for candidate_header in headers.into_iter().flatten() {
        for candidate_secret in secrets.into_iter().flatten() {
            if verify_custd_signature_at(candidate_secret, candidate_header, body, tolerance, now) {
                return true;
            }
        }
    }
    false
}

/// [`verify_custd_signature`] with your own tolerance and clock.
pub fn verify_custd_signature_at(
    secret: &str,
    header: &str,
    body: &[u8],
    tolerance: Duration,
    now: SystemTime,
) -> bool {
    header
        .strip_prefix("t=")
        .and_then(|header| header.split_once(",v1="))
        .is_some_and(|(signed_at, signature)| {
            is_signed(secret, signed_at, signature, body, tolerance, now)
        })
}

/// Reports whether Custd signed this alert or app notification webhook recently. False for
/// anything malformed.
///
/// `secret` is the webhook's signing secret, `header` and `timestamp` the `X-Custd-Signature` and
/// `X-Custd-Timestamp` headers exactly as received, and `body` the raw request body before any
/// JSON parsing.
pub fn verify_custd_notification_signature(
    secret: &str,
    header: &str,
    timestamp: &str,
    body: &[u8],
) -> bool {
    verify_custd_notification_signature_at(
        secret,
        header,
        timestamp,
        body,
        DEFAULT_SIGNATURE_TOLERANCE,
        SystemTime::now(),
    )
}

/// [`verify_custd_notification_signature`] with your own tolerance and clock.
pub fn verify_custd_notification_signature_at(
    secret: &str,
    header: &str,
    timestamp: &str,
    body: &[u8],
    tolerance: Duration,
    now: SystemTime,
) -> bool {
    header
        .strip_prefix("v1=")
        .is_some_and(|signature| is_signed(secret, timestamp, signature, body, tolerance, now))
}

/// What every Custd signature is checked against, whichever headers carry it.
fn is_signed(
    secret: &str,
    signed_at: &str,
    signature: &str,
    body: &[u8],
    tolerance: Duration,
    now: SystemTime,
) -> bool {
    let digits = signed_at.bytes().all(|byte| byte.is_ascii_digit());
    if !digits || !(1..=15).contains(&signed_at.len()) {
        return false;
    }
    let now = now.duration_since(UNIX_EPOCH).unwrap_or_default().as_secs();
    let recent = signed_at
        .parse::<u64>()
        .is_ok_and(|signed| signed.abs_diff(now) <= tolerance.as_secs());
    let Some(signature) = parse_hex(signature) else {
        return false;
    };
    if secret.is_empty() || !recent {
        return false;
    }
    let signed = [signed_at.as_bytes(), b".", body].concat();
    let key = hmac::Key::new(hmac::HMAC_SHA256, secret.as_bytes());
    hmac::verify(&key, &signed, &signature).is_ok()
}

fn parse_hex(signature: &str) -> Option<Vec<u8>> {
    if signature.len() != 64 {
        return None;
    }
    let nibbles: Option<Vec<u8>> = signature.bytes().map(lower_hex).collect();
    let bytes = nibbles?
        .chunks(2)
        .map(|pair| pair[0] << 4 | pair[1])
        .collect();
    Some(bytes)
}

fn lower_hex(byte: u8) -> Option<u8> {
    match byte {
        b'0'..=b'9' => Some(byte - b'0'),
        b'a'..=b'f' => Some(byte - b'a' + 10),
        _ => None,
    }
}

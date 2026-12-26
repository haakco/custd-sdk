//! Checks the signature Custd puts on webhook deliveries and durable job calls.

use std::time::{Duration, SystemTime, UNIX_EPOCH};

use ring::hmac;

/// Carries the signature on a customer webhook delivery.
pub const CUSTD_WEBHOOK_SIGNATURE_HEADER: &str = "X-Custd-Webhook-Signature";
/// Carries the signature on a durable job call to your app.
pub const CUSTD_JOB_SIGNATURE_HEADER: &str = "X-Custd-Job-Signature";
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

/// [`verify_custd_signature`] with your own tolerance and clock.
pub fn verify_custd_signature_at(
    secret: &str,
    header: &str,
    body: &[u8],
    tolerance: Duration,
    now: SystemTime,
) -> bool {
    let Some((signed_at, signature)) = parse_signature(header) else {
        return false;
    };
    let now = now.duration_since(UNIX_EPOCH).unwrap_or_default().as_secs();
    let recent = signed_at
        .parse::<u64>()
        .is_ok_and(|signed| signed.abs_diff(now) <= tolerance.as_secs());
    if secret.is_empty() || !recent {
        return false;
    }
    let signed = [signed_at.as_bytes(), b".", body].concat();
    let key = hmac::Key::new(hmac::HMAC_SHA256, secret.as_bytes());
    hmac::verify(&key, &signed, &signature).is_ok()
}

fn parse_signature(header: &str) -> Option<(&str, Vec<u8>)> {
    let (signed_at, signature) = header.strip_prefix("t=")?.split_once(",v1=")?;
    let digits = signed_at.bytes().all(|byte| byte.is_ascii_digit());
    if !digits || !(1..=15).contains(&signed_at.len()) || signature.len() != 64 {
        return None;
    }
    let nibbles: Option<Vec<u8>> = signature.bytes().map(lower_hex).collect();
    let bytes = nibbles?
        .chunks(2)
        .map(|pair| pair[0] << 4 | pair[1])
        .collect();
    Some((signed_at, bytes))
}

fn lower_hex(byte: u8) -> Option<u8> {
    match byte {
        b'0'..=b'9' => Some(byte - b'0'),
        b'a'..=b'f' => Some(byte - b'a' + 10),
        _ => None,
    }
}

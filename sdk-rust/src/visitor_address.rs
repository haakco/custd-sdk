//! Reads the visitor's address of a request Custd passed to a hosted app.

use std::net::IpAddr;
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use base64::Engine as _;
use base64::engine::general_purpose::STANDARD;
use ring::signature::{ED25519, UnparsedPublicKey};

use crate::custd_signature::DEFAULT_SIGNATURE_TOLERANCE;

/// Carries the visitor's address, signed by Custd, on each request it passes to a hosted app.
pub const CUSTD_VISITOR_ADDRESS_HEADER: &str = "X-Custd-Visitor-Address";
/// Environment value a hosted app checks the signed address with.
pub const CUSTD_VISITOR_PUBLIC_KEY_ENV: &str = "CUSTD_VISITOR_PUBLIC_KEY";
/// Environment value listing the platform's proxies, for [`forwarded_visitor_address`].
pub const CUSTD_TRUSTED_PROXY_CIDRS_ENV: &str = "CUSTD_TRUSTED_PROXY_CIDRS";

const SIGNATURE_CONTEXT: &str = "custd-visitor-address-v1";
const SIGNATURE_BYTES: usize = 64;

/// The visitor's address when Custd signed it for this environment recently. None for anything
/// else, including a missing or malformed value.
///
/// `public_key` is the app's `CUSTD_VISITOR_PUBLIC_KEY`, `environment_id` its
/// `CUSTD_ENVIRONMENT_ID` and `header` the `X-Custd-Visitor-Address` header exactly as received.
pub fn verify_custd_visitor_address(
    public_key: &str,
    environment_id: &str,
    header: &str,
) -> Option<IpAddr> {
    verify_custd_visitor_address_at(
        public_key,
        environment_id,
        header,
        DEFAULT_SIGNATURE_TOLERANCE,
        SystemTime::now(),
    )
}

/// [`verify_custd_visitor_address`] with your own tolerance and clock.
pub fn verify_custd_visitor_address_at(
    public_key: &str,
    environment_id: &str,
    header: &str,
    tolerance: Duration,
    now: SystemTime,
) -> Option<IpAddr> {
    let (signed_at, rest) = header.strip_prefix("t=")?.split_once(",ip=")?;
    let (address, signature) = rest.split_once(",v1=")?;
    let digits = signed_at.bytes().all(|byte| byte.is_ascii_digit());
    if environment_id.is_empty() || !digits || !(1..=15).contains(&signed_at.len()) {
        return None;
    }
    let now = now.duration_since(UNIX_EPOCH).unwrap_or_default().as_secs();
    if signed_at.parse::<u64>().ok()?.abs_diff(now) > tolerance.as_secs() {
        return None;
    }
    let message = [SIGNATURE_CONTEXT, environment_id, signed_at, address].join("\n");
    let key = STANDARD.decode(public_key).ok()?;
    UnparsedPublicKey::new(&ED25519, key)
        .verify(message.as_bytes(), &parse_signature(signature)?)
        .ok()?;
    address.parse().ok()
}

fn parse_signature(signature: &str) -> Option<Vec<u8>> {
    let lower = |byte: u8| matches!(byte, b'0'..=b'9' | b'a'..=b'f');
    if signature.len() != SIGNATURE_BYTES * 2 || !signature.bytes().all(lower) {
        return None;
    }
    (0..SIGNATURE_BYTES)
        .map(|index| u8::from_str_radix(&signature[index * 2..index * 2 + 2], 16).ok())
        .collect()
}

/// The visitor's address from `X-Forwarded-For`: the last entry that is not one of the platform's
/// proxies (`CUSTD_TRUSTED_PROXY_CIDRS`: comma-separated ranges or addresses). Entries before it
/// are the caller's own claim and are ignored. None when there is no such entry, or when an entry
/// or a range cannot be read.
pub fn forwarded_visitor_address(forwarded_for: &str, trusted_proxy_cidrs: &str) -> Option<IpAddr> {
    let trusted = trusted_proxy_cidrs
        .split(',')
        .map(str::trim)
        .filter(|entry| !entry.is_empty())
        .map(ProxyRange::parse)
        .collect::<Option<Vec<_>>>()?;
    for entry in forwarded_for.rsplit(',') {
        let address: IpAddr = entry.trim().parse().ok()?;
        if !trusted.iter().any(|range| range.contains(address)) {
            return Some(address);
        }
    }
    None
}

struct ProxyRange {
    network: IpAddr,
    prefix: u32,
}

impl ProxyRange {
    fn parse(entry: &str) -> Option<Self> {
        let (network, prefix) = match entry.split_once('/') {
            Some((network, prefix)) => (network, Some(prefix)),
            None => (entry, None),
        };
        let network: IpAddr = network.parse().ok()?;
        let widest = bits(network).1;
        let prefix = match prefix {
            Some(text) => text.parse().ok().filter(|prefix| *prefix <= widest)?,
            None => widest,
        };
        Some(Self { network, prefix })
    }

    fn contains(&self, address: IpAddr) -> bool {
        let (network, width) = bits(self.network);
        let (address, address_width) = bits(address);
        let shift = width - self.prefix;
        width == address_width
            && network.checked_shr(shift).unwrap_or(0) == address.checked_shr(shift).unwrap_or(0)
    }
}

/// An address as a number, and how many bits its family has.
fn bits(address: IpAddr) -> (u128, u32) {
    match address {
        IpAddr::V4(v4) => (u128::from(u32::from(v4)), 32),
        IpAddr::V6(v6) => (u128::from(v6), 128),
    }
}

//! Errors a mobile app reports before anyone signs in (`/api/v1/errors/mobile/intake`), sent with
//! a Site's mobile error key instead of a bearer token.
//!
//! The report shape follows the ingest-api's strict allowlist: 16 KiB at most, 1 to 24 frames, and
//! no message, URL or personal data.

use serde::{Deserialize, Serialize};

use crate::Result;
use crate::client::call_public;
use crate::transport::Method;

const MOBILE_KEY_HEADER: &str = "X-Custd-Mobile-Key";

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum MobileErrorPlatform {
    #[serde(rename = "javascript")]
    JavaScript,
    ReactNative,
    Ios,
    Android,
}

/// Whether the app caught the error.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum MobileErrorMode {
    Handled,
    Unhandled,
}

/// One pre-sign-in error.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MobileErrorReport {
    /// 32 lowercase hex characters; the server makes one when unset.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub event_id: Option<String>,
    pub platform: MobileErrorPlatform,
    /// The error's class name, never its message.
    pub exception_type: String,
    pub frames: Vec<MobileErrorFrame>,
    pub mode: MobileErrorMode,
    pub environment: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub release: Option<String>,
    /// A ULID.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub correlation_id: Option<String>,
    /// A SHA-256 hash as 64 lowercase hex characters, never a raw user id.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub user_key_hash: Option<String>,
}

/// One stack frame.
#[derive(Debug, Clone, PartialEq, Eq, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MobileErrorFrame {
    /// A relative path of at most 256 bytes, without a scheme, query or `..`.
    pub filename: String,
    pub lineno: i64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub colno: Option<i64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub function: Option<String>,
}

/// Custd's receipt for one accepted report.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MobileErrorReceipt {
    pub event_id: String,
    pub accepted: bool,
}

/// Report one pre-sign-in mobile error with a Site's mobile error key (`site_mk_…`).
pub fn capture_mobile_error(
    base_url: &str,
    mobile_key: &str,
    report: &MobileErrorReport,
) -> Result<MobileErrorReceipt> {
    call_public(
        base_url,
        Method::Post,
        "/api/v1/errors/mobile/intake",
        vec![(MOBILE_KEY_HEADER, mobile_key.to_owned())],
        Some(report),
    )
}

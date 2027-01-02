//! Who Custd says is calling, read the two ways a hosted app can.

use axum::{Json, http::HeaderMap};
use custd_sdk::{forwarded_visitor_address, verify_custd_visitor_address};
use serde_json::{Value, json};

/// A null way could not tell. Use the address for rate limits and abuse controls, never one the caller chose.
pub async fn show_visitor(headers: HeaderMap) -> Json<Value> {
    let setting = |name: &str| std::env::var(name).unwrap_or_default();
    let header = |name: &str| {
        let values = headers.get_all(name).iter();
        values
            .filter_map(|value| value.to_str().ok())
            .collect::<Vec<_>>()
            .join(",")
    };
    // The signed header: Custd signs the address, and the app holds only the public key.
    let signed = verify_custd_visitor_address(
        &setting("CUSTD_VISITOR_PUBLIC_KEY"),
        &setting("CUSTD_ENVIRONMENT_ID"),
        &header("x-custd-visitor-address"),
    );
    // The forwarded chain: read from the right, past Custd's proxies.
    let forwarded = forwarded_visitor_address(
        &header("x-forwarded-for"),
        &setting("CUSTD_TRUSTED_PROXY_CIDRS"),
    );
    Json(json!({"address": signed.or(forwarded), "signed": signed, "forwarded": forwarded}))
}

//! Decodes the recorded warming measurements in contract-fixtures/site-insights.json.

use custd_sdk::{SiteWarmPageCacheStatus, SiteWarming};
use serde_json::Value;

#[test]
fn warm_pages_and_a_missing_response_time_decode() {
    let contents = include_str!("../../contract-fixtures/site-insights.json");
    let fixture = serde_json::from_str::<Value>(contents).unwrap();
    let warming = fixture["domain"]["checks"]["warming"].clone();
    let warming: SiteWarming = serde_json::from_value(warming).unwrap();

    assert_eq!(warming.cached_response_ms, Some(0));
    assert_eq!(warming.uncached_response_ms, None);
    let [pricing, account] = warming.pages.as_slice() else {
        panic!("warm pages = {:?}", warming.pages);
    };
    assert_eq!(pricing.cache_status, Some(SiteWarmPageCacheStatus::Hit));
    assert!(account.stopped);
    assert_eq!(account.last_failure.as_deref(), Some("HTTP 403"));
}

//! The visitor address calls against the contract every SDK shares.

use std::time::{Duration, UNIX_EPOCH};

use custd_sdk::{
    forwarded_visitor_address, verify_custd_visitor_address, verify_custd_visitor_address_at,
};
use serde::Deserialize;

#[derive(Deserialize)]
struct Fixture {
    cases: Vec<Case>,
    forwarded: Vec<Forwarded>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Case {
    name: String,
    public_key: String,
    environment_id: String,
    header: String,
    now_unix: u64,
    address: Option<String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Forwarded {
    name: String,
    forwarded_for: String,
    trusted_proxy_cidrs: String,
    address: Option<String>,
}

fn fixture() -> Fixture {
    let fixture: Fixture = serde_json::from_str(include_str!(
        "../../contract-fixtures/custd-visitor-address.json"
    ))
    .expect("fixture");
    assert!(!fixture.cases.is_empty() && !fixture.forwarded.is_empty());
    fixture
}

#[test]
fn checks_the_shared_visitor_address_contract() {
    for case in fixture().cases {
        let address = verify_custd_visitor_address_at(
            &case.public_key,
            &case.environment_id,
            &case.header,
            Duration::from_secs(300),
            UNIX_EPOCH + Duration::from_secs(case.now_unix),
        );
        let expected = case.address.map(|text| text.parse().expect("address"));
        assert_eq!(address, expected, "{}", case.name);
    }
}

#[test]
fn answers_nothing_for_an_empty_header_and_settings() {
    assert_eq!(verify_custd_visitor_address("", "", ""), None);
}

#[test]
fn reads_the_forwarded_chain() {
    for case in fixture().forwarded {
        let address = forwarded_visitor_address(&case.forwarded_for, &case.trusted_proxy_cidrs);
        let expected = case.address.map(|text| text.parse().expect("address"));
        assert_eq!(address, expected, "{}", case.name);
    }
}

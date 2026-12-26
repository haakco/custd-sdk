//! The signature check against the contract every SDK shares.

use std::time::{Duration, UNIX_EPOCH};

use base64::Engine as _;
use base64::engine::general_purpose::STANDARD;
use custd_sdk::{DEFAULT_SIGNATURE_TOLERANCE, verify_custd_signature_at};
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

//! Decodes the app-hosting domain example in contract-fixtures/api/examples/listAppHostingDomains.json.

use custd_sdk::AppHostingDomainList;
use serde_json::Value;

fn domains(example: &str) -> AppHostingDomainList {
    let contents = include_str!("../../contract-fixtures/api/examples/listAppHostingDomains.json");
    let fixture = serde_json::from_str::<Value>(contents).unwrap();
    serde_json::from_value(fixture[example].clone()).unwrap()
}

#[test]
fn a_domain_names_the_company_domain_whose_record_proves_it() {
    let list = domains("maximal");
    let domain = &list.domains[0];
    assert_eq!(domain.company_domain.as_deref(), Some("example.com"));
    assert_eq!(domain.records[0].name, "_custd-challenge.example.com");
}

#[test]
fn a_domain_without_a_company_domain_still_decodes() {
    let domain: custd_sdk::AppHostingDomain = serde_json::from_str(
        r#"{"id":"d2","hostname":"api.example.org","target":"server","state":"proof_needed","main":false,"records":[]}"#,
    )
    .unwrap();
    assert_eq!(domain.company_domain, None);
    assert!(domain.records.is_empty());
}

//! Decodes the app-hosting domain example in contract-fixtures/api/examples/listAppHostingDomains.json.

use custd_sdk::AppHostingDomainList;
use serde_json::Value;

fn example(name: &str) -> Value {
    let contents = include_str!("../../contract-fixtures/api/examples/listAppHostingDomains.json");
    serde_json::from_str::<Value>(contents).unwrap()[name].clone()
}

#[test]
fn a_domain_names_the_company_domain_whose_record_proves_it() {
    let sent = example("maximal");
    let list: AppHostingDomainList = serde_json::from_value(sent.clone()).unwrap();
    let domain = &list.domains[0];
    assert_eq!(
        domain.company_domain.as_deref(),
        sent["domains"][0]["companyDomain"].as_str()
    );
    assert!(domain.company_domain.is_some());
    assert_eq!(
        Some(domain.records[0].name.as_str()),
        sent["domains"][0]["records"][0]["name"].as_str()
    );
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

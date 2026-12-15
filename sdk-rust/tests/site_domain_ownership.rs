//! Decodes the recorded Site domain ownership in contract-fixtures/site-insights.json.

use custd_sdk::SiteDomainOwnership;
use serde_json::Value;

fn ownership(key: &str) -> SiteDomainOwnership {
    let contents = include_str!("../../contract-fixtures/site-insights.json");
    let fixture = serde_json::from_str::<Value>(contents).unwrap();
    serde_json::from_value(fixture[key]["ownership"].clone()).unwrap()
}

#[test]
fn a_domain_names_the_company_domain_whose_record_verifies_it() {
    let covered = ownership("companyDomainVerifiedDomain");
    assert_eq!(covered.verified_by.as_deref(), Some("dns"));
    assert_eq!(
        covered.company_domain_uuid.as_deref(),
        Some("0198a3b2-0000-7000-8000-000000000a01")
    );
    assert_eq!(covered.company_domain.as_deref(), Some("example.com"));
    assert_eq!(
        covered.instructions.dns_record_domain.as_deref(),
        Some("example.com")
    );
}

#[test]
fn instructions_without_a_company_domain_have_no_record() {
    let attested = ownership("domain");
    assert_eq!(attested.instructions.dns_record_name, None);
    assert_eq!(attested.instructions.dns_record_domain, None);
    assert_eq!(attested.company_domain_uuid, None);
    assert!(!attested.instructions.file_url.is_empty());
}

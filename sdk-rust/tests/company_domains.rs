//! Replays contract-fixtures/company-domains.json through the company domain calls.

mod support;

use custd_sdk::{
    COMPANY_DOMAIN_PROOF_METHOD_DNS, COMPANY_DOMAIN_PROOF_METHOD_OPERATOR,
    COMPANY_DOMAIN_PUBLIC_SUFFIX_CODE, COMPANY_DOMAIN_SCOPE_DOMAIN, COMPANY_DOMAIN_STATE_PROVEN,
    COMPANY_DOMAIN_STATE_UNPROVEN, CompanyDomainCreateRequest, CompanyDomainRecord, CustdClient,
    Error,
};
use serde_json::{Value, json};
use support::{Answer, FakeServer, answer};

fn fixture(key: &str) -> String {
    let contents = include_str!("../../contract-fixtures/company-domains.json");
    serde_json::from_str::<Value>(contents).unwrap()[key].to_string()
}

fn start(answers: Vec<Answer>) -> (FakeServer, CustdClient) {
    let server = FakeServer::start(answers);
    let client = CustdClient::new(&server.base_url, "t");
    (server, client)
}

/// The next request's `METHOD target` and JSON body, null when it has none.
fn sent(server: &FakeServer) -> (String, Value) {
    let received = server.next();
    let body = serde_json::from_str(&received.body).unwrap_or(Value::Null);
    (format!("{} {}", received.method, received.target), body)
}

#[test]
fn a_company_lists_adds_checks_and_removes_its_domains() {
    let (server, client) = start(vec![
        answer(200, &fixture("list")),
        answer(201, &fixture("unproven")),
        answer(200, &fixture("unproven")),
        answer(200, &fixture("unproven")),
        answer(204, ""),
    ]);

    let list = client.list_company_domains(None).unwrap();
    let added = client
        .add_company_domain(
            &CompanyDomainCreateRequest {
                name: "www.avantetravel.co.za".to_owned(),
                scope: Some(COMPANY_DOMAIN_SCOPE_DOMAIN.to_owned()),
            },
            None,
        )
        .unwrap();
    client.get_company_domain("d/1", None).unwrap();
    let checked = client.check_company_domain("d-1", None).unwrap();
    client.remove_company_domain("d-1", None).unwrap();

    assert_eq!(
        list.domains[0].proven_by.as_deref(),
        Some(COMPANY_DOMAIN_PROOF_METHOD_DNS)
    );
    assert_eq!(list.domains[1].state, COMPANY_DOMAIN_STATE_UNPROVEN);
    assert_eq!(list.domains[1].proven_at, None);
    assert_eq!(
        added.record,
        CompanyDomainRecord {
            r#type: "TXT".to_owned(),
            name: "_custd-challenge.avantetravel.co.za".to_owned(),
            value: "custd-domain-verification=Zx81kQ".to_owned(),
        }
    );
    assert!(
        checked
            .last_check_failure
            .unwrap()
            .contains("No TXT record")
    );
    let expected = [
        ("GET /api/v1/domains", Value::Null),
        (
            "POST /api/v1/domains",
            json!({"name": "www.avantetravel.co.za", "scope": "domain"}),
        ),
        ("GET /api/v1/domains/d%2F1", Value::Null),
        ("POST /api/v1/domains/d-1/check", Value::Null),
        ("DELETE /api/v1/domains/d-1", Value::Null),
    ];
    for (route, body) in expected {
        assert_eq!(sent(&server), (route.to_owned(), body));
    }
}

#[test]
fn staff_approve_and_withdraw_another_companys_domain() {
    let (server, client) = start(vec![
        answer(200, &fixture("proven")),
        answer(200, &fixture("unproven")),
        answer(200, &fixture("emptyList")),
        answer(201, &fixture("unproven")),
    ]);

    let approved = client.approve_company_domain("d-1", Some("acme")).unwrap();
    client
        .withdraw_company_domain_approval("d-1", Some("acme"))
        .unwrap();
    let empty = client.list_company_domains(Some("acme")).unwrap();
    client
        .add_company_domain(
            &CompanyDomainCreateRequest {
                name: "avantetravel.co.za".to_owned(),
                scope: None,
            },
            Some("acme"),
        )
        .unwrap();

    assert_eq!(approved.state, COMPANY_DOMAIN_STATE_PROVEN);
    assert_eq!(
        approved.proven_by.as_deref(),
        Some(COMPANY_DOMAIN_PROOF_METHOD_OPERATOR)
    );
    assert!(empty.domains.is_empty());
    let expected = [
        (
            "POST /api/v1/domains/d-1/approval?companySlug=acme",
            Value::Null,
        ),
        (
            "DELETE /api/v1/domains/d-1/approval?companySlug=acme",
            Value::Null,
        ),
        ("GET /api/v1/domains?companySlug=acme", Value::Null),
        (
            "POST /api/v1/domains?companySlug=acme",
            json!({"name": "avantetravel.co.za"}),
        ),
    ];
    for (route, body) in expected {
        assert_eq!(sent(&server), (route.to_owned(), body));
    }
}

#[test]
fn a_refusal_carries_its_code() {
    let (server, client) = start(vec![answer(422, &fixture("publicSuffixProblem"))]);

    let refusal = client
        .add_company_domain(
            &CompanyDomainCreateRequest {
                name: "co.za".to_owned(),
                scope: None,
            },
            None,
        )
        .unwrap_err();

    let Error::Api(refusal) = refusal else {
        panic!("a refusal is an API error");
    };
    assert_eq!(refusal.status, 422);
    assert_eq!(
        refusal.problem.unwrap().code.as_deref(),
        Some(COMPANY_DOMAIN_PUBLIC_SUFFIX_CODE)
    );
    assert_eq!(server.next().header("authorization"), Some("Bearer t"));
}

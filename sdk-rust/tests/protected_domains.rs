//! Replays contract-fixtures/protected-domains.json through the sync and operator calls.

mod support;

use custd_sdk::{
    Conditional, CustdClient, Error, PROTECTED_DOMAIN_RANKING_CODE,
    PROTECTED_DOMAIN_SOURCE_OPERATOR, PROTECTED_DOMAIN_SOURCE_RANKING, ProtectedDomainAddRequest,
    ProtectedDomainExceptionListQuery, ProtectedDomainExceptionRequest, ProtectedDomainListQuery,
    ProtectedDomainSyncAddRequest, ProtectedDomainSyncRemoveRequest,
};
use serde_json::{Value, json};
use support::{Answer, FakeServer, answer};

const ETAG: &str = "\"abc\"";

fn fixture(key: &str) -> String {
    let contents = include_str!("../../contract-fixtures/protected-domains.json");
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
fn an_export_is_conditional_on_its_etag() {
    let mut first = answer(200, &fixture("export"));
    first.headers.push(("ETag", ETAG));
    let (server, client) = start(vec![first, answer(304, "")]);

    let Conditional::Modified { etag, value } = client.export_protected_domains(None).unwrap()
    else {
        panic!("the first export carries the list");
    };
    assert_eq!(etag.as_deref(), Some(ETAG));
    assert_eq!(value.names[0].source, PROTECTED_DOMAIN_SOURCE_OPERATOR);
    assert!(matches!(
        client.export_protected_domains(Some(ETAG)).unwrap(),
        Conditional::NotModified
    ));

    let request = server.next();
    assert_eq!(request.target, "/api/v1/protected-domains/export");
    assert_eq!(request.header("If-None-Match"), None);
    assert_eq!(server.next().header("If-None-Match"), Some(ETAG));
}

#[test]
fn sync_changes_carry_the_staff_reference() {
    let (server, client) = start(vec![
        answer(201, &fixture("domain")),
        answer(409, &fixture("rankingProblem")),
    ]);

    let added = client
        .sync_add_protected_domain(&ProtectedDomainSyncAddRequest {
            name: "absa.co.za".to_owned(),
            reason: "Bank".to_owned(),
            staff_reference: "staff-1".to_owned(),
        })
        .unwrap();
    let refusal = client
        .sync_remove_protected_domain(
            "google.com",
            &ProtectedDomainSyncRemoveRequest {
                reason: "Mistake".to_owned(),
                staff_reference: "staff-1".to_owned(),
            },
        )
        .unwrap_err();

    assert_eq!(added.name, "absa.co.za");
    let Error::Api(refusal) = refusal else {
        panic!("a refusal is an API error");
    };
    assert_eq!(refusal.status, 409);
    assert_eq!(
        refusal.problem.unwrap().code.as_deref(),
        Some(PROTECTED_DOMAIN_RANKING_CODE)
    );
    assert_eq!(
        sent(&server),
        (
            "POST /api/v1/protected-domains".to_owned(),
            json!({"name": "absa.co.za", "reason": "Bank", "staffReference": "staff-1"})
        )
    );
    assert_eq!(
        sent(&server),
        (
            "DELETE /api/v1/protected-domains/google.com".to_owned(),
            json!({"reason": "Mistake", "staffReference": "staff-1"})
        )
    );
}

#[test]
fn the_operator_manages_names_and_exceptions() {
    let (server, client) = start(vec![
        answer(200, &fixture("list")),
        answer(201, &fixture("domain")),
        answer(204, ""),
        answer(200, &fixture("held")),
        answer(200, &fixture("exceptionList")),
        answer(201, &fixture("exception")),
        answer(204, ""),
    ]);

    let page = client
        .list_protected_domains(&ProtectedDomainListQuery {
            search: Some("absa".to_owned()),
            source: Some(PROTECTED_DOMAIN_SOURCE_RANKING.to_owned()),
            limit: Some(50),
            offset: Some(100),
        })
        .unwrap();
    client
        .add_protected_domain(&ProtectedDomainAddRequest {
            name: "absa.co.za".to_owned(),
            reason: "Bank".to_owned(),
        })
        .unwrap();
    client.remove_protected_domain("d/1", "Mistake").unwrap();
    let held = client.list_protected_domain_held_names().unwrap();
    let exceptions = client
        .list_protected_domain_exceptions(&ProtectedDomainExceptionListQuery {
            search: Some("acme".to_owned()),
            ..Default::default()
        })
        .unwrap();
    client
        .allow_protected_domain_exception(&ProtectedDomainExceptionRequest {
            company_slug: "acme".to_owned(),
            name: "absa.co.za".to_owned(),
            reason: "Our client".to_owned(),
        })
        .unwrap();
    client
        .withdraw_protected_domain_exception("e-1", "Left")
        .unwrap();

    assert_eq!(page.total, 9001);
    assert_eq!(held.held_names[0].surface, "sign_in");
    assert_eq!(exceptions.exceptions[0].company_name, "Acme Inc");
    let admin = "/api/v1/admin/protected-domain";
    for (route, body) in [
        (
            format!("GET {admin}s?search=absa&source=ranking&limit=50&offset=100"),
            Value::Null,
        ),
        (
            format!("POST {admin}s"),
            json!({"name": "absa.co.za", "reason": "Bank"}),
        ),
        (
            format!("DELETE {admin}s/d%2F1"),
            json!({"reason": "Mistake"}),
        ),
        (format!("GET {admin}s/held"), Value::Null),
        (format!("GET {admin}-exceptions?search=acme"), Value::Null),
        (
            format!("POST {admin}-exceptions"),
            json!({"companySlug": "acme", "name": "absa.co.za", "reason": "Our client"}),
        ),
        (
            format!("DELETE {admin}-exceptions/e-1"),
            json!({"reason": "Left"}),
        ),
    ] {
        assert_eq!(sent(&server), (route, body));
    }
}

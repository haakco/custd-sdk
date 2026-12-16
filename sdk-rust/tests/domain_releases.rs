//! Replays contract-fixtures/domain-releases.json through the staff domain release calls.

mod support;

use custd_sdk::{
    CustdClient, DOMAIN_HOLDING_IN_USE_MAIL_ROUTES_HERE, DOMAIN_HOLDING_STATE_RELEASED,
    DOMAIN_HOLDING_SURFACE_APP, DOMAIN_IN_USE_CODE, DomainReleaseRequest, Error,
};
use serde_json::{Value, json};
use support::{Answer, FakeServer, answer};

fn fixture(key: &str) -> String {
    let contents = include_str!("../../contract-fixtures/domain-releases.json");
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

fn request(reason: &str) -> DomainReleaseRequest {
    DomainReleaseRequest {
        name: "www.avantetravel.co.za".to_owned(),
        company_slug: "avante".to_owned(),
        reason: reason.to_owned(),
    }
}

#[test]
fn staff_list_the_holders_then_release_one_companys_holdings() {
    let (server, client) = start(vec![
        answer(200, &fixture("holders")),
        answer(200, &fixture("release")),
    ]);

    let holders = client
        .list_domain_holders("www.avantetravel.co.za")
        .unwrap();
    let released = client
        .release_domain(&request("Owner proved it elsewhere"))
        .unwrap();

    assert_eq!(holders.holders[0].surface, DOMAIN_HOLDING_SURFACE_APP);
    assert_eq!(holders.holders[0].in_use, None);
    assert!(holders.holders[0].permanent.is_some());
    assert_eq!(
        holders.holders[1].in_use.as_deref(),
        Some(DOMAIN_HOLDING_IN_USE_MAIL_ROUTES_HERE)
    );
    assert_eq!(released.holdings[0].state, DOMAIN_HOLDING_STATE_RELEASED);
    assert_eq!(
        sent(&server),
        (
            "GET /api/v1/admin/domain-holders?name=www.avantetravel.co.za".to_owned(),
            Value::Null
        )
    );
    assert_eq!(
        sent(&server),
        (
            "POST /api/v1/admin/domain-releases".to_owned(),
            json!({"name": "www.avantetravel.co.za", "companySlug": "avante", "reason": "Owner proved it elsewhere"})
        )
    );
}

#[test]
fn a_name_nobody_holds_is_an_empty_list() {
    let (_server, client) = start(vec![answer(200, &fixture("emptyHolders"))]);

    assert!(
        client
            .list_domain_holders("nobody.example.com")
            .unwrap()
            .holders
            .is_empty()
    );
}

#[test]
fn a_refusal_carries_its_code() {
    let (server, client) = start(vec![answer(409, &fixture("inUseProblem"))]);

    let refusal = client.release_domain(&request("r")).unwrap_err();

    let Error::Api(refusal) = refusal else {
        panic!("a refusal is an API error");
    };
    assert_eq!(refusal.status, 409);
    assert_eq!(
        refusal.problem.unwrap().code.as_deref(),
        Some(DOMAIN_IN_USE_CODE)
    );
    assert_eq!(server.next().header("authorization"), Some("Bearer t"));
}

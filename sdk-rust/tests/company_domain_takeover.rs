//! Replays contract-fixtures/domain-takeover.json through the company domain takeover calls.

mod support;

use custd_sdk::{
    CustdClient, DOMAIN_HOLDING_STATE_RELEASED, DOMAIN_HOLDING_STATE_RELEASING,
    DOMAIN_HOLDING_SURFACE_APP, DOMAIN_PROOF_MISSING_CODE, DOMAIN_TAKEOVER_REFUSED_CODE, Error,
    TAKEOVER_REFUSAL_RECORD_PUBLISHED,
};
use serde_json::Value;
use support::{Answer, FakeServer, answer};

fn fixture(key: &str) -> String {
    let contents = include_str!("../../contract-fixtures/domain-takeover.json");
    serde_json::from_str::<Value>(contents).unwrap()[key].to_string()
}

fn start(answers: Vec<Answer>) -> (FakeServer, CustdClient) {
    let server = FakeServer::start(answers);
    let client = CustdClient::new(&server.base_url, "t");
    (server, client)
}

/// The next request's `METHOD target` and its body.
fn sent(server: &FakeServer) -> (String, String) {
    let received = server.next();
    (
        format!("{} {}", received.method, received.target),
        received.body,
    )
}

#[test]
fn a_company_previews_the_takeover_then_takes_over() {
    let (server, client) = start(vec![
        answer(200, &fixture("preview")),
        answer(200, &fixture("takeOver")),
    ]);

    let preview = client
        .preview_company_domain_takeover("d/1", Some("acme"))
        .unwrap();
    let taken = client.take_over_company_domain("d-1", None).unwrap();

    let (takeable, refused) = (&preview.holdings[0], &preview.holdings[1]);
    assert_eq!(preview.domain, "avantetravel.co.za");
    assert_eq!(takeable.refusal, None);
    assert_eq!(takeable.surface, DOMAIN_HOLDING_SURFACE_APP);
    assert_eq!(
        refused.refusal.as_deref(),
        Some(TAKEOVER_REFUSAL_RECORD_PUBLISHED)
    );
    assert!(
        refused
            .refusal_detail
            .as_deref()
            .unwrap()
            .contains("still published")
    );
    assert_eq!(taken.holdings[0].state, DOMAIN_HOLDING_STATE_RELEASED);
    assert_eq!(taken.holdings[1].state, DOMAIN_HOLDING_STATE_RELEASING);
    assert_eq!(
        sent(&server),
        (
            "GET /api/v1/domains/d%2F1/take-over?companySlug=acme".to_owned(),
            String::new()
        )
    );
    assert_eq!(
        sent(&server),
        (
            "POST /api/v1/domains/d-1/take-over".to_owned(),
            String::new()
        )
    );
}

#[test]
fn no_holdings_is_an_empty_list() {
    let (_server, client) = start(vec![answer(200, &fixture("emptyPreview"))]);

    assert!(
        client
            .preview_company_domain_takeover("d-1", None)
            .unwrap()
            .holdings
            .is_empty()
    );
}

#[test]
fn refusals_carry_their_codes() {
    for (key, code) in [
        ("refusedProblem", DOMAIN_TAKEOVER_REFUSED_CODE),
        ("proofMissingProblem", DOMAIN_PROOF_MISSING_CODE),
    ] {
        let (server, client) = start(vec![answer(409, &fixture(key))]);

        let Error::Api(refusal) = client.take_over_company_domain("d-1", None).unwrap_err() else {
            panic!("a refusal is an API error");
        };
        assert_eq!(refusal.status, 409);
        assert_eq!(refusal.problem.unwrap().code.as_deref(), Some(code));
        assert_eq!(server.next().header("authorization"), Some("Bearer t"));
    }
}

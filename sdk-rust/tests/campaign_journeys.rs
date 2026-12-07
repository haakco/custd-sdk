mod support;

use custd_sdk::{
    CampaignContactEvent, CampaignJourneyDraft, CampaignJourneyRunRequest, CustdClient,
};
use serde_json::{Value, json};
use support::{FakeServer, answer};

const COMPANY: &str = "agency store/001";

fn draft() -> Value {
    json!({
        "name": "New customers",
        "definition": {
            "entry": {"kind": "signup"},
            "goal": "purchase.made",
            "steps": [
                {
                    "id": "hello", "kind": "send",
                    "email": {"revision": "rev-a", "values": {}},
                    "emailB": {"revision": "rev-b", "values": {"name": "Sam"}},
                },
                {"id": "pause", "kind": "wait", "waitHours": 24},
                {"id": "check", "kind": "condition", "event": "trial.started", "otherwise": "done"},
                {"id": "done", "kind": "exit"},
            ],
        },
    })
}

#[test]
fn journeys_use_the_company_routes_and_keep_their_steps() {
    let mut journey = json!({
        "uuid": "journey/1", "version": 2, "running": false,
        "contacts": {"active": 4, "completed": 3, "goal": 2, "withdrawn": 1, "failed": 0},
        "emails": [{"stepId": "hello", "version": "b", "sent": 5, "goals": 2, "linkQuery": "utm_campaign=hello"}],
    });
    journey["name"] = draft()["name"].clone();
    journey["definition"] = draft()["definition"].clone();
    let one = journey.to_string();
    let server = FakeServer::start(vec![
        answer(200, &json!({"journeys": [journey]}).to_string()),
        answer(201, &one),
        answer(200, &one),
        answer(200, &one),
    ]);
    let client = CustdClient::new(&server.base_url, "tenant");
    let request: CampaignJourneyDraft = serde_json::from_value(draft()).unwrap();

    let listed = client.list_campaign_journeys(COMPANY).unwrap();
    assert_eq!(serde_json::to_value(&listed.journeys[0]).unwrap(), journey);
    let created = client.create_campaign_journey(COMPANY, &request).unwrap();
    assert_eq!(created, listed.journeys[0]);
    client
        .save_campaign_journey(COMPANY, &created.uuid, &request)
        .unwrap();
    let pause = CampaignJourneyRunRequest { running: false };
    client
        .run_campaign_journey(COMPANY, &created.uuid, &pause)
        .unwrap();

    let root = "/api/v1/campaign-email/journeys/agency%20store%2F001";
    let list = server.next();
    assert_eq!((list.method.as_str(), list.target.as_str()), ("GET", root));
    for (method, target, body) in [
        ("POST", root.to_owned(), draft()),
        ("PUT", format!("{root}/journey%2F1"), draft()),
        (
            "PUT",
            format!("{root}/journey%2F1/running"),
            json!({"running": false}),
        ),
    ] {
        let sent = server.next();
        assert_eq!(sent.method, method);
        assert_eq!(sent.target, target);
        assert_eq!(serde_json::from_str::<Value>(&sent.body).unwrap(), body);
    }
}

#[test]
fn contact_event_sends_its_id_and_reports_a_repeat() {
    let event = json!({
        "id": "0193dcde-33e0-710a-a507-55fc9a4c142b", "email": "sample@example.test",
        "name": "trial.started", "occurredAt": "2026-12-08T10:00:00Z",
    });
    let server = FakeServer::start(vec![answer(200, r#"{"recorded":false}"#)]);
    let client = CustdClient::new(&server.base_url, "app-token");
    let request: CampaignContactEvent = serde_json::from_value(event.clone()).unwrap();

    let receipt = client
        .record_campaign_contact_event("acme", &request)
        .unwrap();
    assert!(!receipt.recorded);
    let sent = server.next();
    assert_eq!(sent.method, "POST");
    assert_eq!(sent.target, "/api/v1/campaign-email/contacts/acme/events");
    assert_eq!(sent.header("authorization"), Some("Bearer app-token"));
    assert_eq!(serde_json::from_str::<Value>(&sent.body).unwrap(), event);
}

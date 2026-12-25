mod support;

use custd_sdk::{
    CampaignAudienceSegmentDraft, CampaignContactCsvImportError, CampaignContactValue,
    CampaignMessageArchiveQuery, CustdClient, Error, ReportingEmailDeliveryRecipient,
    ReportingEmailDeliveryRoute, record_metadata,
};
use serde_json::json;
use support::{Answer, FakeServer, answer};

const COMPANY: &str = "agency store/001";
const ROOT: &str = "/api/v1/campaign-email/contacts/agency%20store%2F001";

#[test]
fn csv_preserves_raw_bytes_row_refusals_request_id_and_cursor() {
    let csv = "email,name\r\nsample@example.test,\"Doe, Jane\"\r\n";
    let server = FakeServer::start(vec![
        answer(200, r#"{"imported":1,"refusals":[]}"#),
        Answer {
            status: 422,
            headers: vec![("X-Request-Id", "contact-refused")],
            body:
                r#"{"imported":0,"refusals":[{"row":2,"field":"name","reason":"unknown field"}]}"#
                    .into(),
        },
        Answer {
            status: 200,
            headers: vec![
                ("Content-Type", "text/csv; charset=utf-8"),
                ("X-Custd-Next-Cursor", "page+/="),
            ],
            body: csv.into(),
        },
    ]);
    let client = CustdClient::new(&server.base_url, "tenant");

    assert_eq!(
        client
            .import_campaign_contacts_csv(COMPANY, csv.as_bytes().to_vec())
            .unwrap()
            .imported,
        1
    );
    let (result, metadata) =
        record_metadata(|| client.import_campaign_contacts_csv(COMPANY, csv.as_bytes().to_vec()));
    let CampaignContactCsvImportError::Refused { result, request_id } = result.unwrap_err() else {
        panic!("expected typed contact CSV refusal");
    };
    assert_eq!(request_id.as_deref(), Some("contact-refused"));
    assert_eq!(metadata.request_id, request_id);
    assert_eq!(result.imported, 0);
    assert_eq!(result.refusals[0].row, 2);
    assert_eq!(result.refusals[0].field.as_deref(), Some("name"));

    let page = client
        .export_campaign_contacts_csv(COMPANY, Some("after+/="))
        .unwrap();
    assert_eq!(page.content, csv.as_bytes());
    assert_eq!(page.next_after.as_deref(), Some("page+/="));

    for _ in 0..2 {
        let sent = server.next();
        assert_eq!(sent.method, "POST");
        assert_eq!(sent.target, format!("{ROOT}/import"));
        assert_eq!(sent.header("authorization"), Some("Bearer tenant"));
        assert_eq!(sent.header("content-type"), Some("text/csv"));
        assert_eq!(sent.body, csv);
    }
    let export = server.next();
    assert_eq!(export.method, "GET");
    assert_eq!(export.target, format!("{ROOT}/export?after=after%2B%2F%3D"));
    assert_eq!(export.header("accept"), Some("text/csv"));
    assert_eq!(export.header("authorization"), Some("Bearer tenant"));
}

#[test]
fn saved_segments_send_typed_predicates_to_the_named_company() {
    let item = json!({
        "uuid": "segment", "name": "Subscribers", "audienceListId": "list",
        "predicates": [{"key":"score","integer":0},{"key":"paid","boolean":false}]
    });
    let server = FakeServer::start(vec![
        answer(200, &json!({"segments":[item]}).to_string()),
        answer(201, &item.to_string()),
    ]);
    let client = CustdClient::new(&server.base_url, "tenant");
    let listed = client.list_campaign_audience_segments(COMPANY).unwrap();
    let created = client
        .create_campaign_audience_segment(
            COMPANY,
            &CampaignAudienceSegmentDraft {
                name: "Subscribers".into(),
                audience_list_id: "list".into(),
                predicates: vec![
                    CampaignContactValue {
                        key: "score".into(),
                        integer: Some(0),
                        text: None,
                        boolean: None,
                        date: None,
                    },
                    CampaignContactValue {
                        key: "paid".into(),
                        boolean: Some(false),
                        text: None,
                        integer: None,
                        date: None,
                    },
                ],
            },
        )
        .unwrap();

    assert_eq!(listed.segments, vec![created]);
    let list = server.next();
    assert_eq!(list.method, "GET");
    assert_eq!(list.target, format!("{ROOT}/segments"));
    let create = server.next();
    assert_eq!(create.method, "POST");
    assert_eq!(create.target, list.target);
    assert_eq!(create.header("authorization"), Some("Bearer tenant"));
    let body: serde_json::Value = serde_json::from_str(&create.body).unwrap();
    assert_eq!(body["predicates"], item["predicates"]);
}

#[test]
fn reporting_recipient_preserves_optional_route() {
    let legacy = json!({
        "occurredAt": "2026-12-04T00:00:00Z", "outcome": "remote_accepted", "recipientId": "opaque",
    });
    let old = serde_json::from_value::<ReportingEmailDeliveryRecipient>(legacy.clone()).unwrap();
    assert_eq!(old.delivery_route, None);
    assert_eq!(serde_json::to_value(old).unwrap(), legacy);

    let mut routed = legacy;
    routed["deliveryRoute"] = json!("mailbox");
    let new = serde_json::from_value::<ReportingEmailDeliveryRecipient>(routed.clone()).unwrap();
    assert_eq!(
        new.delivery_route,
        Some(ReportingEmailDeliveryRoute::Mailbox)
    );
    assert_eq!(serde_json::to_value(new).unwrap(), routed);
}

#[test]
fn message_archive_export_returns_the_json_lines_or_the_refusal() {
    let lines = "{\"deliveryUuid\":\"d-1\"}\n{\"deliveryUuid\":\"d-2\"}\n";
    let server = FakeServer::start(vec![
        Answer {
            status: 200,
            headers: vec![("Content-Type", "application/x-ndjson")],
            body: lines.into(),
        },
        answer(
            403,
            r#"{"title":"Forbidden","status":403,"nothingChanged":true}"#,
        ),
        answer(503, r#"{"title":"Unavailable","status":503}"#),
    ]);
    let client = CustdClient::new(&server.base_url, "tenant");
    let query = CampaignMessageArchiveQuery {
        recipient: Some("a@example.test".to_owned()),
        delivery_uuid: None,
    };

    let export = client
        .export_campaign_message_archives(COMPANY, &query)
        .unwrap();
    assert_eq!(
        (export.content_type.as_str(), export.bytes.as_slice()),
        ("application/x-ndjson", lines.as_bytes())
    );
    assert_eq!(
        server.next().target,
        "/api/v1/campaign-email/archives/agency%20store%2F001/export?recipient=a%40example.test"
    );
    for nothing_changed in [true, false] {
        let Err(Error::Api(refused)) = client.export_campaign_message_archives(COMPANY, &query)
        else {
            panic!("expected a refusal");
        };
        assert_eq!(refused.nothing_changed(), nothing_changed);
    }
}

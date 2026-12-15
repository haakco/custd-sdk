mod support;

use std::collections::BTreeMap;

use custd_sdk::{
    CampaignCrmConnectorRequest, CampaignCrmSyncDeliveryState, CampaignCrmSyncRequest,
    CampaignEmailAddressCheckReason, CampaignEmailAddressCheckRequest,
    CampaignEmailAddressCheckStatus, CampaignInboundEmailDomainCreateRequest,
    CampaignInboundEmailEraseRequest, CampaignLeadScoreRuleRequest, CampaignLeadScoreTriggerKind,
    CampaignLeadScoresQuery, CampaignMessageArchiveEraseRequest, CampaignMessageArchiveQuery,
    CampaignTrackingMetricsQuery, CampaignTrackingSettingsRequest, CustdClient,
};
use serde_json::{Value, json};
use support::{FakeServer, answer};

const COMPANY: &str = "agency store/001";
const ENCODED_COMPANY: &str = "agency%20store%2F001";

#[test]
fn address_checks_encode_company_and_decode_verdicts() {
    let response = json!({
        "results": [
            {
                "input": "Sam@Example.test",
                "normalizedEmail": "sam@example.test",
                "status": "valid",
                "reason": "mx_found",
                "isRole": false,
                "checkedAt": "2026-12-11T10:00:00Z",
            },
            {
                "input": "bad@",
                "status": "invalid",
                "reason": "syntax",
                "isRole": false,
                "checkedAt": "2026-12-11T10:00:00Z",
            },
            {
                "input": "ops@slow.test",
                "normalizedEmail": "ops@slow.test",
                "status": "unknown",
                "reason": "dns_lookup_unavailable",
                "isRole": true,
                "checkedAt": "2026-12-11T10:00:00Z",
            },
        ]
    });
    let server = FakeServer::start(vec![answer(200, &response.to_string())]);
    let client = CustdClient::new(&server.base_url, "tenant");

    let checked = client
        .check_campaign_email_addresses(
            COMPANY,
            &CampaignEmailAddressCheckRequest {
                addresses: vec![
                    "Sam@Example.test".to_owned(),
                    "bad@".to_owned(),
                    "ops@slow.test".to_owned(),
                ],
            },
        )
        .unwrap();

    assert_eq!(checked.results.len(), 3);
    assert_eq!(
        checked.results[0].status,
        CampaignEmailAddressCheckStatus::Valid
    );
    assert_eq!(
        checked.results[0].reason,
        CampaignEmailAddressCheckReason::MxFound
    );
    assert_eq!(
        checked.results[1].status,
        CampaignEmailAddressCheckStatus::Invalid
    );
    assert_eq!(
        checked.results[1].reason,
        CampaignEmailAddressCheckReason::Syntax
    );
    assert_eq!(
        checked.results[2].status,
        CampaignEmailAddressCheckStatus::Unknown
    );
    assert_eq!(
        checked.results[2].reason,
        CampaignEmailAddressCheckReason::DnsLookupUnavailable
    );
    assert!(checked.results[2].is_role);

    let sent = server.next();
    assert_eq!(sent.method, "POST");
    assert_eq!(sent.header("authorization"), Some("Bearer tenant"));
    assert_eq!(
        sent.target,
        format!("/api/v1/campaign-email/address-checks/{ENCODED_COMPANY}")
    );
    assert_eq!(
        serde_json::from_str::<Value>(&sent.body).unwrap(),
        json!({"addresses": ["Sam@Example.test", "bad@", "ops@slow.test"]})
    );
}

#[test]
fn tracking_and_archives_round_trip_filters_and_payloads() {
    let settings = json!({
        "trackingEnabled": true,
        "openTrackingEnabled": true,
        "clickTrackingEnabled": false,
        "brandedBaseUrl": "https://track.example.test",
        "archiveEnabled": true,
        "archiveRetentionDays": 90,
        "operatorArchiveAllowed": true,
        "updatedAt": "2026-12-11T10:00:00Z",
    });
    let metrics = json!({
        "journeyId": "j-1",
        "counts": {
            "humanOpens": 12,
            "automatedOpens": 3,
            "humanClicks": 5,
            "automatedClicks": 1,
        },
        "byStep": [
            {
                "stepId": "hello",
                "emailVersion": "a",
                "counts": {
                    "humanOpens": 12,
                    "automatedOpens": 3,
                    "humanClicks": 5,
                    "automatedClicks": 1,
                },
            }
        ],
    });
    let archive_item = json!({
        "deliveryUuid": "del/1",
        "messageUuid": "msg-1",
        "templateId": "campaign",
        "recipientEmail": "sam@example.test",
        "fromAddress": "news@example.test",
        "subject": "Update",
        "compressedBytes": 420,
        "sentAt": "2026-12-11T09:00:00Z",
        "expiresAt": "2027-01-10T09:00:00Z",
    });
    let mut archive_detail = archive_item.clone();
    archive_detail["html"] = json!("<p>Hello</p>");
    archive_detail["text"] = json!("Hello");

    let server = FakeServer::start(vec![
        answer(200, &settings.to_string()),
        answer(200, &settings.to_string()),
        answer(200, &metrics.to_string()),
        answer(200, &json!({"items": [archive_item]}).to_string()),
        answer(200, &archive_detail.to_string()),
        answer(200, r#"{"erasedCount":2}"#),
    ]);
    let client = CustdClient::new(&server.base_url, "tenant");

    let read_settings = client.get_campaign_tracking_settings(COMPANY).unwrap();
    assert!(read_settings.tracking_enabled);
    assert_eq!(read_settings.archive_retention_days, 90);

    let updated = client
        .update_campaign_tracking_settings(
            COMPANY,
            &CampaignTrackingSettingsRequest {
                tracking_enabled: true,
                open_tracking_enabled: true,
                click_tracking_enabled: false,
                branded_base_url: "https://track.example.test".to_owned(),
                archive_enabled: true,
                archive_retention_days: 90,
            },
        )
        .unwrap();
    assert_eq!(updated, read_settings);

    let summary = client
        .get_campaign_tracking_metrics(
            COMPANY,
            &CampaignTrackingMetricsQuery {
                delivery_uuid: None,
                run_id: Some("run-1".to_owned()),
                journey_id: Some("j-1".to_owned()),
            },
        )
        .unwrap();
    assert_eq!(summary.counts.human_opens, 12);
    assert_eq!(summary.by_step.len(), 1);

    let archives = client
        .list_campaign_message_archives(
            COMPANY,
            &CampaignMessageArchiveQuery {
                recipient: Some("sam@example.test".to_owned()),
                delivery_uuid: None,
            },
        )
        .unwrap();
    assert_eq!(archives.items.len(), 1);

    let detail = client
        .get_campaign_message_archive(COMPANY, "del/1")
        .unwrap();
    assert_eq!(detail.html, "<p>Hello</p>");

    let erased = client
        .erase_campaign_message_archives(
            COMPANY,
            &CampaignMessageArchiveEraseRequest {
                recipient_email: Some("sam@example.test".to_owned()),
                delivery_uuid: None,
            },
        )
        .unwrap();
    assert_eq!(erased.erased_count, 2);

    let reqs: Vec<_> = (0..6).map(|_| server.next()).collect();
    assert_eq!(
        (reqs[0].method.as_str(), reqs[0].target.as_str()),
        (
            "GET",
            format!("/api/v1/campaign-email/tracking-settings/{ENCODED_COMPANY}").as_str()
        )
    );
    assert_eq!(
        (reqs[1].method.as_str(), reqs[1].target.as_str()),
        (
            "PUT",
            format!("/api/v1/campaign-email/tracking-settings/{ENCODED_COMPANY}").as_str()
        )
    );
    assert_eq!(
        reqs[2].target,
        format!(
            "/api/v1/campaign-email/tracking-metrics/{ENCODED_COMPANY}?runId=run-1&journeyId=j-1"
        )
    );
    assert_eq!(
        reqs[3].target,
        format!("/api/v1/campaign-email/archives/{ENCODED_COMPANY}?recipient=sam%40example.test")
    );
    assert_eq!(
        reqs[4].target,
        format!("/api/v1/campaign-email/archives/{ENCODED_COMPANY}/del%2F1")
    );
    assert_eq!(
        (reqs[5].method.as_str(), reqs[5].target.as_str()),
        (
            "POST",
            format!("/api/v1/campaign-email/archives/{ENCODED_COMPANY}/erase").as_str()
        )
    );
    assert_eq!(
        serde_json::from_str::<Value>(&reqs[5].body).unwrap(),
        json!({"recipientEmail": "sam@example.test"})
    );
}

#[test]
fn lead_scoring_and_inbound_domains_cover_crud_and_erasure() {
    let rule = json!({
        "uuid": "rule/1",
        "name": "Visited pricing",
        "enabled": true,
        "triggerKind": "event",
        "eventName": "pricing.viewed",
        "points": 15,
        "maxPerContact": 3,
        "createdAt": "2026-12-11T10:00:00Z",
        "updatedAt": "2026-12-11T10:00:00Z",
    });
    let domain = json!({
        "uuid": "dom/1",
        "domain": "replies.example.test",
        "companyDomain": "example.test",
        "proofRecord": {
            "type": "TXT",
            "name": "_custd-challenge.example.test",
            "value": "custd-domain-verification=abc",
        },
        "emitContactEvent": true,
        "deliverWebhook": true,
        "retentionDays": 30,
        "createdAt": "2026-12-11T10:00:00Z",
        "updatedAt": "2026-12-11T10:00:00Z",
    });

    let server = FakeServer::start(vec![
        answer(200, &json!({"rules": [rule]}).to_string()),
        answer(201, &rule.to_string()),
        answer(200, &rule.to_string()),
        answer(204, ""),
        answer(
            200,
            r#"{"scores":[{"email":"sam@example.test","score":45,"updatedAt":"2026-12-11T10:00:00Z"}]}"#,
        ),
        answer(200, &json!({"domains": [domain]}).to_string()),
        answer(201, &domain.to_string()),
        answer(200, &domain.to_string()),
        answer(204, ""),
        answer(200, r#"{"deleted":4}"#),
    ]);
    let client = CustdClient::new(&server.base_url, "tenant");

    let rule_req = CampaignLeadScoreRuleRequest {
        name: "Visited pricing".to_owned(),
        enabled: Some(true),
        trigger_kind: CampaignLeadScoreTriggerKind::Event,
        event_name: Some("pricing.viewed".to_owned()),
        field_key: None,
        field_type: None,
        text_value: None,
        integer_value: None,
        boolean_value: None,
        date_value: None,
        points: 15,
        max_per_contact: Some(3),
    };
    assert_eq!(
        client
            .list_campaign_lead_score_rules(COMPANY)
            .unwrap()
            .rules
            .len(),
        1
    );
    let created_rule = client
        .create_campaign_lead_score_rule(COMPANY, &rule_req)
        .unwrap();
    assert_eq!(created_rule.points, 15);
    client
        .update_campaign_lead_score_rule(COMPANY, "rule/1", &rule_req)
        .unwrap();
    client
        .delete_campaign_lead_score_rule(COMPANY, "rule/1")
        .unwrap();
    let scores = client
        .list_campaign_lead_scores(
            COMPANY,
            &CampaignLeadScoresQuery {
                email: Some("sam@example.test".to_owned()),
                limit: Some(20),
            },
        )
        .unwrap();
    assert_eq!(scores.scores[0].score, 45);

    assert_eq!(
        client
            .list_campaign_inbound_email_domains(COMPANY)
            .unwrap()
            .domains
            .len(),
        1
    );
    client
        .create_campaign_inbound_email_domain(
            COMPANY,
            &CampaignInboundEmailDomainCreateRequest {
                domain: "replies.example.test".to_owned(),
                emit_contact_event: Some(true),
                deliver_webhook: Some(true),
                retention_days: Some(30),
            },
        )
        .unwrap();
    let unverified = client
        .verify_campaign_inbound_email_domain(COMPANY, "dom/1")
        .unwrap();
    assert!(unverified.verified_at.is_none());
    assert_eq!(unverified.company_domain.as_deref(), Some("example.test"));
    assert_eq!(
        unverified.proof_record.map(|record| record.name).as_deref(),
        Some("_custd-challenge.example.test")
    );
    client
        .revoke_campaign_inbound_email_domain(COMPANY, "dom/1")
        .unwrap();
    let erased = client
        .erase_campaign_inbound_email_messages(
            COMPANY,
            &CampaignInboundEmailEraseRequest {
                message_uuid: None,
                email: Some("sam@example.test".to_owned()),
            },
        )
        .unwrap();
    assert_eq!(erased.deleted, 4);

    let reqs: Vec<_> = (0..10).map(|_| server.next()).collect();
    assert_eq!(
        reqs[2].target,
        format!("/api/v1/campaign-email/lead-scoring/rules/{ENCODED_COMPANY}/rule%2F1")
    );
    assert_eq!(reqs[3].method, "DELETE");
    assert_eq!(
        reqs[4].target,
        format!(
            "/api/v1/campaign-email/lead-scoring/scores/{ENCODED_COMPANY}?email=sam%40example.test&limit=20"
        )
    );
    assert_eq!(
        reqs[7].target,
        format!("/api/v1/campaign-email/inbound-domains/{ENCODED_COMPANY}/dom%2F1/verify")
    );
    assert_eq!(reqs[8].method, "DELETE");
    assert_eq!(
        reqs[9].target,
        format!("/api/v1/campaign-email/inbound-messages/{ENCODED_COMPANY}/erase")
    );
}

#[test]
fn crm_connectors_redact_credential_in_debug_and_round_trip_sync() {
    let req = CampaignCrmConnectorRequest {
        name: "CRM".to_owned(),
        endpoint_url: "https://crm.example.test/webhook".to_owned(),
        auth_header_name: Some("X-API-Key".to_owned()),
        credential: Some("super-secret-token".to_owned()),
        clear_credential: false,
        field_mapping: BTreeMap::from([("contact_email".to_owned(), "email".to_owned())]),
        enabled: Some(true),
    };
    let debug = format!("{req:?}");
    assert!(!debug.contains("super-secret-token"));
    assert!(debug.contains("<redacted>"));

    let connector = json!({
        "uuid": "conn/1",
        "name": "CRM",
        "endpointUrl": "https://crm.example.test/webhook",
        "authHeaderName": "X-API-Key",
        "hasCredential": true,
        "fieldMapping": {"contact_email": "email"},
        "enabled": true,
        "createdAt": "2026-12-11T10:00:00Z",
        "updatedAt": "2026-12-11T10:00:00Z",
    });
    let mut revoked = connector.clone();
    revoked["revokedAt"] = json!("2026-12-11T11:00:00Z");
    let delivery = json!({
        "uuid": "sync-1",
        "connectorId": "conn/1",
        "idempotencyKey": "key-1",
        "email": "sam@example.test",
        "payloadHash": "abc123",
        "state": "pending",
        "attemptCount": 0,
        "createdAt": "2026-12-11T10:00:00Z",
        "updatedAt": "2026-12-11T10:00:00Z",
    });

    let server = FakeServer::start(vec![
        answer(200, &json!({"connectors": [connector]}).to_string()),
        answer(201, &connector.to_string()),
        answer(200, &connector.to_string()),
        answer(200, &revoked.to_string()),
        answer(202, &delivery.to_string()),
        answer(200, &json!({"deliveries": [delivery]}).to_string()),
    ]);
    let client = CustdClient::new(&server.base_url, "tenant");

    assert_eq!(
        client
            .list_campaign_crm_connectors(COMPANY)
            .unwrap()
            .connectors
            .len(),
        1
    );
    let created = client.create_campaign_crm_connector(COMPANY, &req).unwrap();
    assert!(created.has_credential);
    client
        .update_campaign_crm_connector(COMPANY, "conn/1", &req)
        .unwrap();
    let rev = client
        .revoke_campaign_crm_connector(COMPANY, "conn/1")
        .unwrap();
    assert!(rev.revoked_at.is_some());
    let queued = client
        .queue_campaign_crm_sync(
            COMPANY,
            "conn/1",
            &CampaignCrmSyncRequest {
                email: "sam@example.test".to_owned(),
                idempotency_key: Some("key-1".to_owned()),
            },
        )
        .unwrap();
    assert_eq!(queued.state, CampaignCrmSyncDeliveryState::Pending);
    let deliveries = client
        .list_campaign_crm_sync_deliveries(COMPANY, "conn/1", Some(10))
        .unwrap();
    assert_eq!(deliveries.deliveries.len(), 1);

    let reqs: Vec<_> = (0..6).map(|_| server.next()).collect();
    assert_eq!(
        reqs[2].target,
        format!("/api/v1/campaign-email/crm-connectors/{ENCODED_COMPANY}/conn%2F1")
    );
    assert_eq!(
        reqs[3].target,
        format!("/api/v1/campaign-email/crm-connectors/{ENCODED_COMPANY}/conn%2F1/revoke")
    );
    assert_eq!(
        reqs[4].target,
        format!("/api/v1/campaign-email/crm-connectors/{ENCODED_COMPANY}/conn%2F1/sync")
    );
    assert_eq!(
        reqs[5].target,
        format!(
            "/api/v1/campaign-email/crm-connectors/{ENCODED_COMPANY}/conn%2F1/deliveries?limit=10"
        )
    );
}

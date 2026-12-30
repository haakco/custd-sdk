use custd_sdk::{
    CampaignAudienceList, CampaignAudienceListResponse, CampaignConfirmation,
    CampaignDraftPreviewResult, CampaignEmailRevision, CampaignEmailRevisionPublishRequest,
    CampaignPermission, CampaignRecipient, CampaignRenderRequest, CampaignRenderResult,
    CampaignRunScheduleRequest, CampaignRunStatus, PreviewOwnedCampaignEmailDraftRequest,
    PreviewOwnedCampaignEmailRevisionRequest, PublishOwnedCampaignEmailRevisionRequest,
};

use super::{body, round_trip};
use crate::surface_conformance::{Row, bodiless, row};

pub fn rows() -> Vec<Row> {
    vec![
        bodiless(
            "notification-api GET /api/v1/campaign-email/contacts/{companySlug}/export",
            "/api/v1/campaign-email/contacts/acme/export?after=next",
            |c| drop(c.custd.export_campaign_contacts_csv("acme", Some("next"))),
        ),
        row(
            "notification-api GET /api/v1/campaign-email/contacts/{companySlug}/segments",
            "/api/v1/campaign-email/contacts/acme/segments",
            |c| drop(c.custd.list_campaign_audience_segments("acme")),
            round_trip::<custd_sdk::CampaignAudienceSegmentList>,
        ),
        row(
            "notification-api POST /api/v1/campaign-email/contacts/{companySlug}/import",
            "/api/v1/campaign-email/contacts/acme/import",
            |c| {
                drop(
                    c.custd
                        .import_campaign_contacts_csv("acme", b"email\n".to_vec()),
                )
            },
            round_trip::<custd_sdk::CampaignContactCsvImport>,
        ),
        row(
            "notification-api POST /api/v1/campaign-email/contacts/{companySlug}/segments",
            "/api/v1/campaign-email/contacts/acme/segments",
            |c| {
                drop(c.custd.create_campaign_audience_segment(
                    "acme",
                    &body::<custd_sdk::CampaignAudienceSegmentDraft>(
                        r#"{"name":"Subscribers","audienceListId":"list","predicates":[]}"#,
                    ),
                ))
            },
            round_trip::<custd_sdk::CampaignAudienceSegment>,
        ),
        row(
            "notification-api GET /api/v1/campaign-email/journeys/{companySlug}",
            "/api/v1/campaign-email/journeys/acme",
            |c| drop(c.custd.list_campaign_journeys("acme")),
            round_trip::<custd_sdk::CampaignJourneyList>,
        ),
        row(
            "notification-api POST /api/v1/campaign-email/journeys/{companySlug}",
            "/api/v1/campaign-email/journeys/acme",
            |c| {
                drop(c.custd.create_campaign_journey(
                    "acme",
                    &body::<custd_sdk::CampaignJourneyDraft>(
                        r#"{"name":"x","definition":{"entry":{"kind":"signup"},"steps":[]}}"#,
                    ),
                ))
            },
            round_trip::<custd_sdk::CampaignJourney>,
        ),
        row(
            "notification-api PUT /api/v1/campaign-email/journeys/{companySlug}/{journeyId}",
            "/api/v1/campaign-email/journeys/acme/j1",
            |c| {
                drop(c.custd.save_campaign_journey(
                    "acme",
                    "j1",
                    &body::<custd_sdk::CampaignJourneyDraft>(
                        r#"{"name":"x","definition":{"entry":{"kind":"signup"},"steps":[]}}"#,
                    ),
                ))
            },
            round_trip::<custd_sdk::CampaignJourney>,
        ),
        row(
            "notification-api PUT /api/v1/campaign-email/journeys/{companySlug}/{journeyId}/running",
            "/api/v1/campaign-email/journeys/acme/j1/running",
            |c| {
                drop(c.custd.run_campaign_journey(
                    "acme",
                    "j1",
                    &custd_sdk::CampaignJourneyRunRequest { running: true },
                ))
            },
            round_trip::<custd_sdk::CampaignJourney>,
        ),
        row(
            "notification-api GET /api/v1/campaign-email/newsletters/{companySlug}",
            "/api/v1/campaign-email/newsletters/acme",
            |c| drop(c.custd.list_campaign_newsletters("acme")),
            round_trip::<custd_sdk::CampaignNewsletterList>,
        ),
        row(
            "notification-api POST /api/v1/campaign-email/newsletters/{companySlug}",
            "/api/v1/campaign-email/newsletters/acme",
            |c| {
                drop(c.custd.schedule_campaign_newsletter(
                    "acme",
                    &body::<custd_sdk::CampaignNewsletterRequest>(
                        r#"{"id":"x","scheduledAt":"x","campaign":{"revision":"x","values":{}}}"#,
                    ),
                ))
            },
            round_trip::<custd_sdk::CampaignNewsletter>,
        ),
        row(
            "notification-api POST /api/v1/campaign-email/newsletters/{companySlug}/{newsletterId}/cancel",
            "/api/v1/campaign-email/newsletters/acme/n1/cancel",
            |c| drop(c.custd.cancel_campaign_newsletter("acme", "n1")),
            round_trip::<custd_sdk::CampaignNewsletter>,
        ),
        row(
            "notification-api POST /api/v1/campaign-email/contacts/{companySlug}/events",
            "/api/v1/campaign-email/contacts/acme/events",
            |c| {
                drop(c.custd.record_campaign_contact_event(
                    "acme",
                    &body::<custd_sdk::CampaignContactEvent>(
                        r#"{"id":"x","email":"x","name":"x","occurredAt":"x"}"#,
                    ),
                ))
            },
            round_trip::<custd_sdk::CampaignContactEventReceipt>,
        ),
        row(
            "notification-api GET /api/v1/campaign-email/contacts/{companySlug}/fields",
            "/api/v1/campaign-email/contacts/acme/fields",
            |c| drop(c.custd.list_campaign_contact_fields("acme")),
            round_trip::<custd_sdk::CampaignContactFieldList>,
        ),
        row(
            "notification-api POST /api/v1/campaign-email/contacts/{companySlug}/fields",
            "/api/v1/campaign-email/contacts/acme/fields",
            |c| {
                drop(c.custd.create_campaign_contact_field(
                    "acme",
                    &body::<custd_sdk::CampaignContactField>(
                        r#"{"key":"score","label":"Score","type":"integer"}"#,
                    ),
                ))
            },
            round_trip::<custd_sdk::CampaignContactField>,
        ),
        row(
            "notification-api PUT /api/v1/campaign-email/contacts/{companySlug}",
            "/api/v1/campaign-email/contacts/acme",
            |c| {
                drop(c.custd.upsert_campaign_contact_profile(
                    "acme",
                    &body::<custd_sdk::CampaignContactProfileUpdate>(
                        r#"{"email":"sample@example.test","values":[]}"#,
                    ),
                ))
            },
            round_trip::<custd_sdk::CampaignContactProfile>,
        ),
        row(
            "notification-api GET /api/v1/campaign-email/contacts/{companySlug}/profiles/{profileID}",
            "/api/v1/campaign-email/contacts/acme/profiles/0193dcde-33e0-710a-a507-55fc9a4c142b",
            |c| {
                drop(
                    c.custd.get_campaign_contact_profile(
                        "acme",
                        "0193dcde-33e0-710a-a507-55fc9a4c142b",
                    ),
                )
            },
            round_trip::<custd_sdk::CampaignContactProfileDetail>,
        ),
        row(
            "notification-api PUT /api/v1/campaign-email/signup-forms/{companySlug}",
            "/api/v1/campaign-email/signup-forms/acme",
            |c| {
                drop(c.custd.set_campaign_signup_form(
                    "acme",
                    &custd_sdk::CampaignSignupFormRequest { enabled: false },
                ))
            },
            round_trip::<custd_sdk::CampaignSignupForm>,
        ),
        row(
            "notification-api GET /api/v1/campaign-email/signup-forms/{companySlug}",
            "/api/v1/campaign-email/signup-forms/acme",
            |c| drop(c.custd.get_campaign_signup_form("acme")),
            round_trip::<custd_sdk::CampaignSignupForm>,
        ),
        bodiless(
            "notification-api PUT /api/v1/campaign-email/sending-connections/{companySlug}/{stream}",
            "/api/v1/campaign-email/sending-connections/acme/campaign",
            |c| {
                drop(c.custd.set_sending_connection(
                    "acme",
                    custd_sdk::SendingStream::Campaign,
                    &custd_sdk::SendingConnectionRequest {
                        from: "news@example.invalid".to_owned(),
                        token: "send-only".to_owned(),
                    },
                ))
            },
        ),
        bodiless(
            "notification-api DELETE /api/v1/campaign-email/sending-connections/{companySlug}/{stream}",
            "/api/v1/campaign-email/sending-connections/acme/transactional",
            |c| {
                drop(
                    c.custd
                        .remove_sending_connection("acme", custd_sdk::SendingStream::Transactional),
                )
            },
        ),
        row(
            "notification-api GET /api/v1/campaign-email/audience-lists/{companySlug}",
            "/api/v1/campaign-email/audience-lists/acme",
            |c| drop(c.custd.list_campaign_audience_lists("acme")),
            round_trip::<CampaignAudienceListResponse>,
        ),
        row(
            "notification-api POST /api/v1/campaign-email/audience-lists/{companySlug}",
            "/api/v1/campaign-email/audience-lists/acme",
            |c| {
                drop(c.custd.create_campaign_audience_list(
                    "acme",
                    &custd_sdk::CampaignAudienceListCreateRequest {
                        name: "Product News".to_owned(),
                    },
                ))
            },
            round_trip::<CampaignAudienceList>,
        ),
        row(
            "admin-api POST /api/v1/data-spaces/{slug}/campaign-email-drafts/preview",
            "/api/v1/data-spaces/s-1/campaign-email-drafts/preview",
            |c| {
                drop(c.custd.preview_owned_campaign_email_draft(
                    "s-1",
                    &body::<PreviewOwnedCampaignEmailDraftRequest>(
                        r#"{"ownerSubject":"actor","source":{"sourceFormat":"mjml","markup":"<mjml/>","subject":"Subject","previewText":"Preview","text":"Text","variables":{}},"values":{}}"#,
                    ),
                ))
            },
            round_trip::<CampaignDraftPreviewResult>,
        ),
        row(
            "admin-api POST /api/v1/data-spaces/{slug}/campaign-email-revisions",
            "/api/v1/data-spaces/s-1/campaign-email-revisions",
            |c| {
                drop(c.custd.publish_owned_campaign_email_revision(
                    "s-1",
                    &body::<PublishOwnedCampaignEmailRevisionRequest>(
                        r#"{"artifactJson":"x","ownerSubject":"actor","revision":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"}"#,
                    ),
                ))
            },
            round_trip::<CampaignEmailRevision>,
        ),
        row(
            "admin-api POST /api/v1/data-spaces/{slug}/campaign-email-revisions/{revision}/preview",
            "/api/v1/data-spaces/s-1/campaign-email-revisions/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa/preview",
            |c| {
                drop(c.custd.preview_owned_campaign_email_revision(
                    "s-1",
                    &"a".repeat(64),
                    &body::<PreviewOwnedCampaignEmailRevisionRequest>(
                        r#"{"ownerSubject":"actor","slots":{}}"#,
                    ),
                ))
            },
            round_trip::<CampaignRenderResult>,
        ),
        row(
            "admin-api POST /api/v1/admin/campaign-email-permissions/check",
            "/api/v1/admin/campaign-email-permissions/check?companySlug=acme",
            |c| {
                drop(c.custd.check_campaign_email_permission(
                    &body::<CampaignRecipient>(r#"{"email":"x"}"#),
                    Some("acme"),
                ))
            },
            round_trip::<CampaignPermission>,
        ),
        row(
            "admin-api POST /api/v1/admin/campaign-email-permissions/confirm",
            "/api/v1/admin/campaign-email-permissions/confirm?companySlug=acme",
            |c| {
                drop(c.custd.confirm_campaign_email_permission(
                    &body::<CampaignConfirmation>(
                        r#"{"confirmedAt":"x","email":"x","evidenceRef":"x","source":"x"}"#,
                    ),
                    Some("acme"),
                ))
            },
            round_trip::<CampaignPermission>,
        ),
        row(
            "admin-api POST /api/v1/admin/campaign-email-permissions/withdraw",
            "/api/v1/admin/campaign-email-permissions/withdraw?companySlug=acme",
            |c| {
                drop(c.custd.withdraw_campaign_email_permission(
                    &body::<CampaignRecipient>(r#"{"email":"x"}"#),
                    Some("acme"),
                ))
            },
            round_trip::<CampaignPermission>,
        ),
        row(
            "admin-api POST /api/v1/admin/campaign-email-revisions",
            "/api/v1/admin/campaign-email-revisions?companySlug=acme",
            |c| {
                drop(c.custd.publish_campaign_email_revision(
                    &body::<CampaignEmailRevisionPublishRequest>(
                        r#"{"artifactJson":"x","revision":"x"}"#,
                    ),
                    Some("acme"),
                ))
            },
            round_trip::<CampaignEmailRevision>,
        ),
        row(
            "admin-api GET /api/v1/admin/campaign-email-revisions/{revision}",
            "/api/v1/admin/campaign-email-revisions/r-1?companySlug=acme",
            |c| drop(c.custd.read_campaign_email_revision("r-1", Some("acme"))),
            round_trip::<CampaignEmailRevision>,
        ),
        row(
            "admin-api POST /api/v1/admin/campaign-email-revisions/{revision}/render",
            "/api/v1/admin/campaign-email-revisions/r-1/render",
            |c| {
                drop(c.custd.render_campaign_email_revision(
                    "r-1",
                    &body::<CampaignRenderRequest>(r#"{"slots":{}}"#),
                ))
            },
            round_trip::<CampaignRenderResult>,
        ),
        row(
            "admin-api POST /api/v1/admin/campaign-email-revisions/{revision}/preview",
            "/api/v1/admin/campaign-email-revisions/r-1/preview?companySlug=acme",
            |c| {
                drop(c.custd.preview_campaign_email_revision(
                    "r-1",
                    &body::<CampaignRenderRequest>(r#"{"slots":{}}"#),
                    Some("acme"),
                ))
            },
            round_trip::<CampaignRenderResult>,
        ),
        row(
            "admin-api POST /api/v1/admin/campaign-email-runs",
            "/api/v1/admin/campaign-email-runs?companySlug=acme",
            |c| {
                drop(c.custd.schedule_campaign_email_run(&body::<CampaignRunScheduleRequest>(r#"{"audienceListId":"0198a3b2-0000-7000-8000-000000000001","campaign":{"revision":"x","values":{}},"id":"x","recipients":[],"scheduledAt":"x"}"#), Some("acme")))
            },
            round_trip::<CampaignRunStatus>,
        ),
        row(
            "admin-api GET /api/v1/admin/campaign-email-runs/{runId}",
            "/api/v1/admin/campaign-email-runs/r-1?companySlug=acme",
            |c| drop(c.custd.get_campaign_email_run("r-1", Some("acme"))),
            round_trip::<CampaignRunStatus>,
        ),
        row(
            "admin-api POST /api/v1/admin/campaign-email-runs/{runId}/cancel",
            "/api/v1/admin/campaign-email-runs/r-1/cancel?companySlug=acme",
            |c| drop(c.custd.cancel_campaign_email_run("r-1", Some("acme"))),
            round_trip::<CampaignRunStatus>,
        ),
        row(
            "notification-api POST /api/v1/campaign-email/address-checks/{companySlug}",
            "/api/v1/campaign-email/address-checks/acme",
            |c| {
                drop(c.custd.check_campaign_email_addresses(
                    "acme",
                    &custd_sdk::CampaignEmailAddressCheckRequest {
                        addresses: vec!["sam@example.test".to_owned()],
                    },
                ))
            },
            round_trip::<custd_sdk::CampaignEmailAddressCheckResponse>,
        ),
        row(
            "notification-api GET /api/v1/campaign-email/tracking-settings/{companySlug}",
            "/api/v1/campaign-email/tracking-settings/acme",
            |c| drop(c.custd.get_campaign_tracking_settings("acme")),
            round_trip::<custd_sdk::CampaignTrackingSettings>,
        ),
        row(
            "notification-api PUT /api/v1/campaign-email/tracking-settings/{companySlug}",
            "/api/v1/campaign-email/tracking-settings/acme",
            |c| {
                drop(c.custd.update_campaign_tracking_settings(
                    "acme",
                    &custd_sdk::CampaignTrackingSettingsRequest {
                        tracking_enabled: true,
                        open_tracking_enabled: true,
                        click_tracking_enabled: true,
                        branded_base_url: "https://track.example.test".to_owned(),
                        archive_enabled: true,
                        archive_retention_days: 30,
                    },
                ))
            },
            round_trip::<custd_sdk::CampaignTrackingSettings>,
        ),
        row(
            "notification-api GET /api/v1/campaign-email/tracking-metrics/{companySlug}",
            "/api/v1/campaign-email/tracking-metrics/acme?deliveryUuid=d-1&runId=r-1&journeyId=j-1",
            |c| {
                drop(c.custd.get_campaign_tracking_metrics(
                    "acme",
                    &custd_sdk::CampaignTrackingMetricsQuery {
                        delivery_uuid: Some("d-1".to_owned()),
                        run_id: Some("r-1".to_owned()),
                        journey_id: Some("j-1".to_owned()),
                    },
                ))
            },
            round_trip::<custd_sdk::CampaignTrackingSummary>,
        ),
        row(
            "notification-api GET /api/v1/campaign-email/archives/{companySlug}",
            "/api/v1/campaign-email/archives/acme?recipient=sam%40example.test&deliveryUuid=d-1",
            |c| {
                drop(c.custd.list_campaign_message_archives(
                    "acme",
                    &custd_sdk::CampaignMessageArchiveQuery {
                        recipient: Some("sam@example.test".to_owned()),
                        delivery_uuid: Some("d-1".to_owned()),
                    },
                ))
            },
            round_trip::<custd_sdk::CampaignMessageArchiveList>,
        ),
        row(
            "notification-api GET /api/v1/campaign-email/archives/{companySlug}/{deliveryUuid}",
            "/api/v1/campaign-email/archives/acme/d-1",
            |c| drop(c.custd.get_campaign_message_archive("acme", "d-1")),
            round_trip::<custd_sdk::CampaignMessageArchiveDetail>,
        ),
        row(
            "notification-api GET /api/v1/campaign-email/archives/{companySlug}/export",
            "/api/v1/campaign-email/archives/acme/export?recipient=sam%40example.test&deliveryUuid=d-1",
            |c| {
                drop(c.custd.export_campaign_message_archives(
                    "acme",
                    &custd_sdk::CampaignMessageArchiveQuery {
                        recipient: Some("sam@example.test".to_owned()),
                        delivery_uuid: Some("d-1".to_owned()),
                    },
                ))
            },
            round_trip::<serde_json::Value>,
        ),
        row(
            "notification-api POST /campaign-email/confirmations/{companySlug}",
            "/campaign-email/confirmations/acme",
            |c| {
                drop(c.custd.request_campaign_confirmation(
                    "acme",
                    &custd_sdk::CampaignConfirmationRequest {
                        email: "sam@example.test".to_owned(),
                    },
                ))
            },
            round_trip::<custd_sdk::CampaignConfirmationQueued>,
        ),
        row(
            "notification-api POST /api/v1/campaign-email/archives/{companySlug}/erase",
            "/api/v1/campaign-email/archives/acme/erase",
            |c| {
                drop(c.custd.erase_campaign_message_archives(
                    "acme",
                    &custd_sdk::CampaignMessageArchiveEraseRequest {
                        recipient_email: Some("sam@example.test".to_owned()),
                        delivery_uuid: None,
                    },
                ))
            },
            round_trip::<custd_sdk::CampaignMessageArchiveEraseResponse>,
        ),
        row(
            "notification-api GET /api/v1/campaign-email/lead-scoring/rules/{companySlug}",
            "/api/v1/campaign-email/lead-scoring/rules/acme",
            |c| drop(c.custd.list_campaign_lead_score_rules("acme")),
            round_trip::<custd_sdk::CampaignLeadScoreRuleList>,
        ),
        row(
            "notification-api POST /api/v1/campaign-email/lead-scoring/rules/{companySlug}",
            "/api/v1/campaign-email/lead-scoring/rules/acme",
            |c| {
                drop(c.custd.create_campaign_lead_score_rule(
                    "acme",
                    &body::<custd_sdk::CampaignLeadScoreRuleRequest>(
                        r#"{"name":"Trial started","triggerKind":"event","eventName":"trial.started","points":10}"#,
                    ),
                ))
            },
            round_trip::<custd_sdk::CampaignLeadScoreRule>,
        ),
        row(
            "notification-api PUT /api/v1/campaign-email/lead-scoring/rules/{companySlug}/{ruleId}",
            "/api/v1/campaign-email/lead-scoring/rules/acme/rule-1",
            |c| {
                drop(c.custd.update_campaign_lead_score_rule(
                    "acme",
                    "rule-1",
                    &body::<custd_sdk::CampaignLeadScoreRuleRequest>(
                        r#"{"name":"Trial started","triggerKind":"event","eventName":"trial.started","points":15}"#,
                    ),
                ))
            },
            round_trip::<custd_sdk::CampaignLeadScoreRule>,
        ),
        bodiless(
            "notification-api DELETE /api/v1/campaign-email/lead-scoring/rules/{companySlug}/{ruleId}",
            "/api/v1/campaign-email/lead-scoring/rules/acme/rule-1",
            |c| drop(c.custd.delete_campaign_lead_score_rule("acme", "rule-1")),
        ),
        row(
            "notification-api GET /api/v1/campaign-email/lead-scoring/scores/{companySlug}",
            "/api/v1/campaign-email/lead-scoring/scores/acme?email=sam%40example.test&limit=10",
            |c| {
                drop(c.custd.list_campaign_lead_scores(
                    "acme",
                    &custd_sdk::CampaignLeadScoresQuery {
                        email: Some("sam@example.test".to_owned()),
                        limit: Some(10),
                    },
                ))
            },
            round_trip::<custd_sdk::CampaignContactLeadScoreList>,
        ),
        row(
            "notification-api GET /api/v1/campaign-email/inbound-domains/{companySlug}",
            "/api/v1/campaign-email/inbound-domains/acme",
            |c| drop(c.custd.list_campaign_inbound_email_domains("acme")),
            round_trip::<custd_sdk::CampaignInboundEmailDomainList>,
        ),
        row(
            "notification-api POST /api/v1/campaign-email/inbound-domains/{companySlug}",
            "/api/v1/campaign-email/inbound-domains/acme",
            |c| {
                drop(c.custd.create_campaign_inbound_email_domain(
                    "acme",
                    &custd_sdk::CampaignInboundEmailDomainCreateRequest {
                        domain: "replies.example.test".to_owned(),
                        emit_contact_event: Some(true),
                        deliver_webhook: Some(true),
                        retention_days: Some(30),
                    },
                ))
            },
            round_trip::<custd_sdk::CampaignInboundEmailDomain>,
        ),
        row(
            "notification-api POST /api/v1/campaign-email/inbound-domains/{companySlug}/{domainId}/verify",
            "/api/v1/campaign-email/inbound-domains/acme/dom-1/verify",
            |c| {
                drop(
                    c.custd
                        .verify_campaign_inbound_email_domain("acme", "dom-1"),
                )
            },
            round_trip::<custd_sdk::CampaignInboundEmailDomain>,
        ),
        bodiless(
            "notification-api DELETE /api/v1/campaign-email/inbound-domains/{companySlug}/{domainId}",
            "/api/v1/campaign-email/inbound-domains/acme/dom-1",
            |c| {
                drop(
                    c.custd
                        .revoke_campaign_inbound_email_domain("acme", "dom-1"),
                )
            },
        ),
        row(
            "notification-api POST /api/v1/campaign-email/inbound-messages/{companySlug}/erase",
            "/api/v1/campaign-email/inbound-messages/acme/erase",
            |c| {
                drop(c.custd.erase_campaign_inbound_email_messages(
                    "acme",
                    &custd_sdk::CampaignInboundEmailEraseRequest {
                        message_uuid: None,
                        email: Some("sam@example.test".to_owned()),
                    },
                ))
            },
            round_trip::<custd_sdk::CampaignInboundEmailEraseResponse>,
        ),
        row(
            "notification-api GET /api/v1/campaign-email/crm-connectors/{companySlug}",
            "/api/v1/campaign-email/crm-connectors/acme",
            |c| drop(c.custd.list_campaign_crm_connectors("acme")),
            round_trip::<custd_sdk::CampaignCrmConnectorList>,
        ),
        row(
            "notification-api POST /api/v1/campaign-email/crm-connectors/{companySlug}",
            "/api/v1/campaign-email/crm-connectors/acme",
            |c| {
                drop(c.custd.create_campaign_crm_connector(
                    "acme",
                    &custd_sdk::CampaignCrmConnectorRequest {
                        name: "HubSpot".to_owned(),
                        endpoint_url: "https://crm.example.test/sync".to_owned(),
                        ..Default::default()
                    },
                ))
            },
            round_trip::<custd_sdk::CampaignCrmConnector>,
        ),
        row(
            "notification-api PUT /api/v1/campaign-email/crm-connectors/{companySlug}/{connectorId}",
            "/api/v1/campaign-email/crm-connectors/acme/c-1",
            |c| {
                drop(c.custd.update_campaign_crm_connector(
                    "acme",
                    "c-1",
                    &custd_sdk::CampaignCrmConnectorRequest {
                        name: "HubSpot".to_owned(),
                        endpoint_url: "https://crm.example.test/sync".to_owned(),
                        ..Default::default()
                    },
                ))
            },
            round_trip::<custd_sdk::CampaignCrmConnector>,
        ),
        row(
            "notification-api POST /api/v1/campaign-email/crm-connectors/{companySlug}/{connectorId}/revoke",
            "/api/v1/campaign-email/crm-connectors/acme/c-1/revoke",
            |c| drop(c.custd.revoke_campaign_crm_connector("acme", "c-1")),
            round_trip::<custd_sdk::CampaignCrmConnector>,
        ),
        row(
            "notification-api POST /api/v1/campaign-email/crm-connectors/{companySlug}/{connectorId}/sync",
            "/api/v1/campaign-email/crm-connectors/acme/c-1/sync",
            |c| {
                drop(c.custd.queue_campaign_crm_sync(
                    "acme",
                    "c-1",
                    &custd_sdk::CampaignCrmSyncRequest {
                        email: "sam@example.test".to_owned(),
                        idempotency_key: Some("sync-1".to_owned()),
                    },
                ))
            },
            round_trip::<custd_sdk::CampaignCrmSyncDelivery>,
        ),
        row(
            "notification-api GET /api/v1/campaign-email/crm-connectors/{companySlug}/{connectorId}/deliveries",
            "/api/v1/campaign-email/crm-connectors/acme/c-1/deliveries?limit=25",
            |c| {
                drop(
                    c.custd
                        .list_campaign_crm_sync_deliveries("acme", "c-1", Some(25)),
                )
            },
            round_trip::<custd_sdk::CampaignCrmSyncDeliveryList>,
        ),
    ]
}

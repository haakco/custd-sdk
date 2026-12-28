//! Replays contract-fixtures/support-desk.json across all Support Desk client-server, staff/desk,
//! environment server credential, error, and Custd sign-in token helper cases.

mod support;

use custd_sdk::{
    AddSupportMailboxSourceRequest, AddSupportMessageRequest, AddSupportStaffNoteRequest,
    AssignSupportTicketRequest, ChangeSupportTicketTagsRequest,
    ConnectSupportDeskEnvironmentRequest, CreateEnvironmentServerCredentialRequest,
    CreateSupportDeskRequest, CreateSupportDownloadLinkInput, CreateSupportMailboxRequest,
    CreateSupportTicketLinkRequest, CustdClient, LinkSupportTicketAccountRequest,
    ListSupportQueueOptions, ListSupportTicketsOptions, MarkSupportTicketReadRequest,
    MergeSupportTicketRequest, MoveSupportTicketMailboxRequest, OpenSupportStaffTicketRequest,
    OpenSupportTicketRequest, RenameSupportTagRequest, ReplySupportStaffTicketRequest,
    ResolveSupportTicketRequest, SaveSupportDraftRequest, ScheduleSupportStaffReplyRequest,
    SendSupportSourceTestRequest, SetSupportTicketPriorityRequest, SnoozeSupportTicketRequest,
    SupportAccount, SupportActiveWriter, SupportActorUser, SupportDesk, SupportEnvironmentClient,
    SupportMailbox, SupportPublicMessage, SupportSavedReplyRequest, SupportStaffQueueItem,
    SupportStaffTicket, UpdateEnvironmentServerCredentialRequest, UpdateSupportDeskSettingsInput,
    UpdateSupportMailboxRequest, support_actor_from_sign_in_token,
};
use serde_json::{Value, json};
use support::{Answer, FakeServer, answer};

fn fixture_root() -> Value {
    serde_json::from_str(include_str!("../../contract-fixtures/support-desk.json")).unwrap()
}

fn no_content() -> Answer {
    Answer {
        status: 204,
        headers: vec![],
        body: String::new(),
    }
}

#[test]
fn support_client_server_operations() {
    let f = fixture_root();
    let ids = &f["ids"];
    let env_uuid = ids["environmentUuid"].as_str().unwrap();
    let ticket_uuid = ids["ticketUuid"].as_str().unwrap();
    let message_uuid = ids["messageUuid"].as_str().unwrap();
    let attachment_uuid = ids["attachmentUuid"].as_str().unwrap();
    let account_id = ids["accountId"].as_str().unwrap();
    let requester_id = ids["requesterId"].as_str().unwrap();

    let server = FakeServer::start(vec![
        answer(201, &f["openTicketResponse"].to_string()),
        answer(200, &f["listTicketsResponse"].to_string()),
        answer(200, &f["ticketDetailResponse"].to_string()),
        answer(200, &f["listMessagesResponse"].to_string()),
        answer(201, &f["addMessageResponse"].to_string()),
        answer(200, &f["resolveTicketResponse"].to_string()),
        no_content(),
        answer(201, &f["uploadAttachmentResponse"].to_string()),
        answer(201, &f["downloadLinkResponse"].to_string()),
        Answer {
            status: 200,
            headers: vec![("Content-Type", "application/zip")],
            body: "PK-support-export".to_owned(),
        },
        answer(200, &f["eraseAccountResponse"].to_string()),
        answer(200, &f["anonymiseRequesterResponse"].to_string()),
    ]);

    let env_client = SupportEnvironmentClient::new(&server.base_url, "support-token", env_uuid);

    let open_req: OpenSupportTicketRequest =
        serde_json::from_value(f["openTicketRequest"].clone()).unwrap();
    let opened = env_client.open_ticket(&open_req, "idem-open-1").unwrap();
    assert_eq!(opened.ticket_uuid, ticket_uuid);
    assert_eq!(opened.number, 1042);

    let listed = env_client
        .list_tickets(&ListSupportTicketsOptions {
            account_id: account_id.to_owned(),
            user_id: Some(requester_id.to_owned()),
            status: Some("waiting_on_support".to_owned()),
            limit: Some(25),
            cursor: Some("c1".to_owned()),
        })
        .unwrap();
    assert_eq!(listed.items.len(), 1);
    assert_eq!(listed.next_cursor.as_deref(), Some("eyJvIjoxfQ"));

    let detail = env_client
        .get_ticket(ticket_uuid, account_id, Some(requester_id))
        .unwrap();
    assert_eq!(detail.participants.len(), 1);
    assert_eq!(detail.links.len(), 1);

    let msgs = env_client
        .list_messages(ticket_uuid, account_id, None)
        .unwrap();
    assert_eq!(msgs.items.len(), 1);
    assert_eq!(msgs.items[0].message_uuid, message_uuid);

    let add_req: AddSupportMessageRequest =
        serde_json::from_value(f["addMessageRequest"].clone()).unwrap();
    let added = env_client
        .add_message(ticket_uuid, &add_req, "idem-msg-1")
        .unwrap();
    assert_eq!(added.sequence, 2);

    let res_req: ResolveSupportTicketRequest =
        serde_json::from_value(f["resolveTicketRequest"].clone()).unwrap();
    let resolved = env_client.resolve_ticket(ticket_uuid, &res_req).unwrap();
    assert_eq!(resolved.status_slug, "resolved");

    let read_req: MarkSupportTicketReadRequest =
        serde_json::from_value(f["markReadRequest"].clone()).unwrap();
    env_client.mark_read(ticket_uuid, &read_req).unwrap();

    let att = env_client
        .upload_attachment(account_id, "screenshot.png", b"png-bytes")
        .unwrap();
    assert_eq!(att.attachment_uuid, attachment_uuid);

    let link_req: CreateSupportDownloadLinkInput =
        serde_json::from_value(f["createAttachmentLinkRequest"].clone()).unwrap();
    let link = env_client
        .create_attachment_link(attachment_uuid, &link_req)
        .unwrap();
    assert!(link.url.contains("tok-123"));

    let exported = env_client.export_account(account_id).unwrap();
    assert_eq!(exported, b"PK-support-export");

    let erased = env_client.erase_account(account_id).unwrap();
    assert_eq!(erased.erased_tickets, 1);

    let anon = env_client.anonymise_requester(requester_id).unwrap();
    assert_eq!(anon.name, "Deleted user");

    let req0 = server.next();
    assert_eq!(req0.method, "POST");
    assert_eq!(
        req0.target,
        format!("/api/v1/support/environments/{env_uuid}/tickets")
    );
    assert_eq!(req0.header("idempotency-key"), Some("idem-open-1"));
    let _req1 = server.next();
    let _req2 = server.next();
    let _req3 = server.next();
    let req4 = server.next();
    assert_eq!(req4.header("idempotency-key"), Some("idem-msg-1"));
    let _req5 = server.next();
    let _req6 = server.next();
    let req7 = server.next();
    assert!(
        req7.header("content-type")
            .unwrap()
            .starts_with("multipart/form-data; boundary=")
    );
    assert!(req7.body.contains("name=\"accountId\""));
    assert!(req7.body.contains("filename=\"screenshot.png\""));
}

#[test]
fn support_staff_operations_and_env_server_credentials() {
    let f = fixture_root();
    let ids = &f["ids"];
    let staff = &f["staff"];
    let creds = &f["environmentServerCredentials"];
    let env_uuid = ids["environmentUuid"].as_str().unwrap();
    let desk_uuid = ids["deskUuid"].as_str().unwrap();
    let mailbox_uuid = ids["mailboxUuid"].as_str().unwrap();
    let ticket_uuid = ids["ticketUuid"].as_str().unwrap();
    let delivery_uuid = ids["deliveryUuid"].as_str().unwrap();
    let export_uuid = ids["exportUuid"].as_str().unwrap();
    let client_id = ids["clientId"].as_str().unwrap();

    let server = FakeServer::start(vec![
        answer(200, &staff["listDesksResponse"].to_string()),
        answer(201, &staff["createDeskResponse"].to_string()),
        answer(200, &staff["listQueueResponse"].to_string()),
        answer(200, &staff["deskSettingsResponse"].to_string()),
        answer(200, &staff["deskSettingsResponse"].to_string()),
        answer(200, &staff["deskStatusResponse"].to_string()),
        answer(200, &staff["listMailboxesResponse"].to_string()),
        answer(201, &staff["mailbox"].to_string()),
        answer(200, &staff["mailbox"].to_string()),
        answer(201, &f["openTicketResponse"].to_string()),
        answer(200, &staff["staffTicketDetailResponse"].to_string()),
        answer(201, &staff["staffReplyMessage"].to_string()),
        answer(201, &staff["staffNoteMessage"].to_string()),
        answer(200, &staff["staffTicket"].to_string()),
        answer(200, &staff["staffTicket"].to_string()),
        answer(200, &staff["staffDraft"].to_string()),
        no_content(),
        answer(200, &staff["retryDeliveryResponse"].to_string()),
        answer(201, &staff["exportResponse"].to_string()),
        answer(200, &staff["exportResponse"].to_string()),
        answer(200, &creds["listResponse"].to_string()),
        answer(201, &creds["createResponse"].to_string()),
        answer(200, &creds["updateResponse"].to_string()),
        no_content(),
    ]);

    let client = CustdClient::new(&server.base_url, "staff-token");
    assert_eq!(client.list_support_desks().unwrap().items.len(), 1);
    let create_desk: CreateSupportDeskRequest =
        serde_json::from_value(staff["createDeskRequest"].clone()).unwrap();
    assert_eq!(
        client
            .create_support_desk(&create_desk)
            .unwrap()
            .desk
            .desk_uuid,
        desk_uuid
    );
    assert_eq!(
        client
            .list_support_queue(&ListSupportQueueOptions {
                view: Some("waiting".to_owned()),
                query: Some("backups".to_owned()),
                ..Default::default()
            })
            .unwrap()
            .items
            .len(),
        1
    );
    assert_eq!(
        client
            .get_support_desk_settings(desk_uuid)
            .unwrap()
            .environment_notice_staff
            .len(),
        1
    );
    let upd_settings: UpdateSupportDeskSettingsInput =
        serde_json::from_value(staff["updateDeskSettingsRequest"].clone()).unwrap();
    assert_eq!(
        client
            .update_support_desk_settings(desk_uuid, &upd_settings)
            .unwrap()
            .desk
            .desk_uuid,
        desk_uuid
    );
    let status = client.get_support_desk_status(desk_uuid).unwrap();
    assert_eq!(status.failed_delivery_count, 1);
    assert_eq!(status.usage_today.emails_sent, 25);
    assert_eq!(status.fair_use_caps.max_emails_per_day, 5000);
    assert_eq!(
        client
            .list_support_mailboxes(desk_uuid)
            .unwrap()
            .items
            .len(),
        1
    );
    let create_mb: CreateSupportMailboxRequest =
        serde_json::from_value(staff["createMailboxRequest"].clone()).unwrap();
    assert_eq!(
        client
            .create_support_mailbox(desk_uuid, &create_mb)
            .unwrap()
            .mailbox_uuid,
        mailbox_uuid
    );
    let upd_mb: UpdateSupportMailboxRequest =
        serde_json::from_value(staff["updateMailboxRequest"].clone()).unwrap();
    assert_eq!(
        client
            .update_support_mailbox(desk_uuid, mailbox_uuid, &upd_mb)
            .unwrap()
            .mailbox_uuid,
        mailbox_uuid
    );
    let open_staff: OpenSupportStaffTicketRequest =
        serde_json::from_value(staff["openStaffTicketRequest"].clone()).unwrap();
    assert_eq!(
        client
            .open_support_staff_ticket(desk_uuid, &open_staff, "idem-staff-open")
            .unwrap()
            .ticket_uuid,
        ticket_uuid
    );
    assert_eq!(
        client
            .get_support_staff_ticket(desk_uuid, ticket_uuid)
            .unwrap()
            .messages
            .len(),
        2
    );
    let reply_req: ReplySupportStaffTicketRequest =
        serde_json::from_value(staff["replyStaffTicketRequest"].clone()).unwrap();
    assert_eq!(
        client
            .reply_support_staff_ticket(desk_uuid, ticket_uuid, &reply_req, "idem-staff-reply")
            .unwrap()
            .kind_slug,
        "public"
    );
    let note_req: AddSupportStaffNoteRequest =
        serde_json::from_value(staff["addStaffNoteRequest"].clone()).unwrap();
    assert_eq!(
        client
            .add_support_staff_note(desk_uuid, ticket_uuid, &note_req, "idem-staff-note")
            .unwrap()
            .kind_slug,
        "note"
    );
    let assign_req: AssignSupportTicketRequest =
        serde_json::from_value(staff["assignTicketRequest"].clone()).unwrap();
    assert_eq!(
        client
            .assign_support_ticket(desk_uuid, ticket_uuid, &assign_req)
            .unwrap()
            .ticket_uuid,
        ticket_uuid
    );
    assert_eq!(
        client
            .resolve_support_staff_ticket(desk_uuid, ticket_uuid)
            .unwrap()
            .ticket_uuid,
        ticket_uuid
    );
    let draft_req: SaveSupportDraftRequest =
        serde_json::from_value(staff["saveDraftRequest"].clone()).unwrap();
    assert_eq!(
        client
            .save_support_draft(desk_uuid, ticket_uuid, &draft_req)
            .unwrap()
            .kind_slug,
        "public"
    );
    client
        .delete_support_draft(desk_uuid, ticket_uuid, Some("note"))
        .unwrap();
    assert_eq!(
        client
            .retry_support_delivery(desk_uuid, delivery_uuid)
            .unwrap()
            .delivery_uuid,
        delivery_uuid
    );
    assert_eq!(
        client.create_support_export(desk_uuid).unwrap().export_uuid,
        export_uuid
    );
    assert_eq!(
        client
            .get_support_export(desk_uuid, export_uuid)
            .unwrap()
            .status,
        "ready"
    );

    // Environment server credentials (P0d)
    assert_eq!(
        client
            .list_environment_server_credentials(env_uuid)
            .unwrap()
            .credentials
            .len(),
        1
    );
    let create_cred: CreateEnvironmentServerCredentialRequest =
        serde_json::from_value(creds["createRequest"].clone()).unwrap();
    assert_eq!(
        client
            .create_environment_server_credential(env_uuid, &create_cred)
            .unwrap()
            .client_secret,
        "sec-once-only"
    );
    let upd_cred: UpdateEnvironmentServerCredentialRequest =
        serde_json::from_value(creds["updateRequest"].clone()).unwrap();
    assert_eq!(
        client
            .update_environment_server_credential(env_uuid, client_id, &upd_cred)
            .unwrap()
            .services,
        vec!["support".to_owned(), "files".to_owned()]
    );
    client
        .delete_environment_server_credential(env_uuid, client_id)
        .unwrap();
}

#[test]
fn support_errors_and_sign_in_token_helper() {
    let f = fixture_root();
    let ids = &f["ids"];
    let env_uuid = ids["environmentUuid"].as_str().unwrap();
    let open_req: OpenSupportTicketRequest =
        serde_json::from_value(f["openTicketRequest"].clone()).unwrap();

    for (name, tc) in f["errors"].as_object().unwrap() {
        let status = tc["status"].as_u64().unwrap() as u16;
        let expected_code = tc["expectedCode"].as_str().unwrap();
        let expected_unavail = tc["expectedUnavailable"].as_bool().unwrap();
        let mut headers = vec![("Content-Type", "application/problem+json")];
        if tc["retryAfterSeconds"].as_u64() == Some(45) {
            headers.push(("Retry-After", "45"));
        }
        let server = FakeServer::start(vec![Answer {
            status,
            headers,
            body: tc["body"].to_string(),
        }]);
        let env_client = SupportEnvironmentClient::new(&server.base_url, "tok", env_uuid);
        let err = env_client
            .open_ticket(&open_req, &format!("idem-{name}"))
            .unwrap_err();
        assert_eq!(err.code.as_str(), expected_code, "case {name}");
        assert_eq!(err.is_unavailable(), expected_unavail, "case {name}");
        if tc["retryAfterSeconds"].as_u64() == Some(45) {
            assert_eq!(err.retry_after_seconds, Some(45));
        }
        if expected_code == "ticket_changed" {
            assert_eq!(err.current_last_sequence, Some(3));
            assert_eq!(err.newer_messages.len(), 1);
        }
    }

    // Sign-in token helper (S4 proof)
    let tokens = &f["signInTokens"];
    let valid = support_actor_from_sign_in_token(
        &format!(
            "Bearer {}",
            tokens["validMatching"]["token"].as_str().unwrap()
        ),
        tokens["validMatching"]["expectedEnvironmentUuid"]
            .as_str()
            .unwrap(),
    )
    .unwrap();
    let expected_acc: SupportAccount =
        serde_json::from_value(tokens["validMatching"]["expectedAccount"].clone()).unwrap();
    let expected_user: SupportActorUser =
        serde_json::from_value(tokens["validMatching"]["expectedUser"].clone()).unwrap();
    assert_eq!(valid.account, expected_acc);
    assert_eq!(valid.user, expected_user);

    let alt = support_actor_from_sign_in_token(
        tokens["validAlternateClaims"]["token"].as_str().unwrap(),
        tokens["validAlternateClaims"]["expectedEnvironmentUuid"]
            .as_str()
            .unwrap(),
    )
    .unwrap();
    assert_eq!(alt.user.id, "u-982");
    assert!(!alt.user.email_verified);

    for bad in [
        "mismatchedEnvironment",
        "missingEnvironment",
        "missingAccount",
    ] {
        assert!(
            support_actor_from_sign_in_token(
                tokens[bad]["token"].as_str().unwrap(),
                tokens[bad]["expectedEnvironmentUuid"].as_str().unwrap(),
            )
            .is_err(),
            "expected refusal for {bad}"
        );
    }
    assert!(support_actor_from_sign_in_token("not-a-jwt", env_uuid).is_err());
}

#[test]
fn support_sf8_routes_and_sf7_public_message_attachments() {
    let f = fixture_root();
    let ids = &f["ids"];
    let desk_uuid = ids["deskUuid"].as_str().unwrap();
    let env_uuid = ids["environmentUuid"].as_str().unwrap();
    let mailbox_uuid = ids["mailboxUuid"].as_str().unwrap();
    let ticket_uuid = ids["ticketUuid"].as_str().unwrap();
    let attachment_uuid = ids["attachmentUuid"].as_str().unwrap();
    let requester_uuid = ids["requesterId"].as_str().unwrap();
    let account_uuid = ids["accountId"].as_str().unwrap();
    let export_uuid = ids["exportUuid"].as_str().unwrap();
    let staff_ticket = f["staff"]["staffTicket"].to_string();

    let server = FakeServer::start(vec![
        answer(
            200,
            &json!({
                "items": [{
                    "deskUuid": desk_uuid,
                    "environmentUuid": env_uuid,
                    "appName": "Billing",
                    "createdAt": "2026-12-20T00:00:00Z",
                    "updatedAt": "2026-12-20T00:00:00Z"
                }]
            })
            .to_string(),
        ),
        answer(
            200,
            &json!({
                "deskUuid": desk_uuid,
                "environmentUuid": env_uuid,
                "appName": "Billing",
                "createdAt": "2026-12-20T00:00:00Z",
                "updatedAt": "2026-12-20T00:00:00Z"
            })
            .to_string(),
        ),
        no_content(),
        // MailboxSourceDTO has no updatedAt in OpenAPI / Go handler
        answer(
            201,
            &json!({
                "sourceUuid": "src-1",
                "mailboxUuid": mailbox_uuid,
                "sourceSlug": "email",
                "state": "active",
                "intakeAddress": "help@reply.example.com",
                "testVerified": false,
                "createdAt": "2026-12-20T00:00:00Z"
            })
            .to_string(),
        ),
        no_content(),
        answer(
            202,
            &json!({
                "messageId": "msg-1",
                "sentAt": "2026-12-20T00:00:00Z",
                "sentTo": "ops@example.com",
                "sourceUuid": "src-1"
            })
            .to_string(),
        ),
        answer(
            200,
            &format!(
                r#"{{"openedCount":1,"tickets":[{staff_ticket}],"failedCount":2,"failures":[
                    {{"inboundUuid":"in-1","code":"rate_limited","message":"Too many emails"}},
                    {{"inboundUuid":"in-2","message":"Try again"}}]}}"#
            ),
        ),
        // Queue filter with errorUuid
        answer(200, &f["staff"]["listQueueResponse"].to_string()),
        // Staff-only error link omits url
        answer(
            201,
            &json!({
                "linkUuid": "lnk-1",
                "kind": "error",
                "id": "err-1",
                "consolePath": "/errors/err-1",
                "appEnvironmentUuid": env_uuid,
                "staffOnly": true,
                "createdAt": "2026-12-20T00:00:00Z"
            })
            .to_string(),
        ),
        no_content(),
        answer(200, &staff_ticket),
        answer(200, &staff_ticket),
        answer(201, &f["uploadAttachmentResponse"].to_string()),
        answer(201, &f["downloadLinkResponse"].to_string()),
        answer(
            200,
            &json!({
                "items": [{
                    "requester": {
                        "requesterUuid": requester_uuid,
                        "name": "Sam Lee",
                        "email": "sam@example.com",
                        "createdAt": "2026-12-20T00:00:00Z"
                    },
                    "ticketCount": 3
                }]
            })
            .to_string(),
        ),
        answer(200, &f["anonymiseRequesterResponse"].to_string()),
        answer(200, &f["eraseAccountResponse"].to_string()),
        Answer {
            status: 200,
            headers: vec![
                ("Content-Type", "image/png"),
                ("Content-Disposition", "attachment; filename=\"shot.png\""),
            ],
            body: "png-raw".to_owned(),
        },
        Answer {
            status: 200,
            headers: vec![("Content-Type", "application/zip")],
            body: "zip-raw".to_owned(),
        },
    ]);

    let client = CustdClient::new(&server.base_url, "staff-token");

    let envs = client.list_support_desk_environments(desk_uuid).unwrap();
    assert_eq!(envs.items[0].app_name, "Billing");
    assert_eq!(server.next().method, "GET");

    let connected = client
        .connect_support_desk_environment(
            desk_uuid,
            env_uuid,
            &ConnectSupportDeskEnvironmentRequest {
                app_name: Some("Billing".to_owned()),
            },
        )
        .unwrap();
    assert_eq!(connected.environment_uuid, env_uuid);
    let req = server.next();
    assert_eq!(req.method, "PUT");
    assert_eq!(
        req.target,
        format!("/api/v1/support/desks/{desk_uuid}/environments/{env_uuid}")
    );

    client
        .disconnect_support_desk_environment(desk_uuid, env_uuid)
        .unwrap();
    let req = server.next();
    assert_eq!(req.method, "DELETE");
    assert_eq!(
        req.target,
        format!("/api/v1/support/desks/{desk_uuid}/environments/{env_uuid}")
    );

    let source = client
        .add_support_mailbox_source(
            desk_uuid,
            mailbox_uuid,
            &AddSupportMailboxSourceRequest {
                source_slug: Some("email".to_owned()),
            },
        )
        .unwrap();
    assert_eq!(source.source_uuid, "src-1");
    assert_eq!(source.updated_at, None);
    let req = server.next();
    assert_eq!(req.method, "POST");
    assert_eq!(
        req.target,
        format!("/api/v1/support/desks/{desk_uuid}/mailboxes/{mailbox_uuid}/sources")
    );

    client
        .delete_support_mailbox_source(desk_uuid, "src-1")
        .unwrap();
    let req = server.next();
    assert_eq!(req.method, "DELETE");
    assert_eq!(
        req.target,
        format!("/api/v1/support/desks/{desk_uuid}/sources/src-1")
    );

    let tested = client
        .test_support_mailbox_source(
            desk_uuid,
            "src-1",
            &SendSupportSourceTestRequest {
                forward_email: "ops@example.com".to_owned(),
            },
        )
        .unwrap();
    assert_eq!(tested.sent_to, "ops@example.com");
    let req = server.next();
    assert_eq!(req.method, "POST");
    assert_eq!(
        req.target,
        format!("/api/v1/support/desks/{desk_uuid}/sources/src-1/test")
    );

    let opened = client
        .open_held_support_mailbox_mail(desk_uuid, "src-1")
        .unwrap();
    assert_eq!(opened.opened_count, 1);
    assert_eq!(opened.tickets.len(), 1);
    assert_eq!(opened.failed_count, 2);
    let codes: Vec<_> = opened.failures.iter().map(|f| f.code.as_deref()).collect();
    assert_eq!(codes, [Some("rate_limited"), None]);
    let req = server.next();
    assert_eq!(req.method, "POST");
    assert_eq!(
        req.target,
        format!("/api/v1/support/desks/{desk_uuid}/sources/src-1/open-held")
    );

    client
        .list_support_queue(&ListSupportQueueOptions {
            error_uuid: Some("err-1".to_owned()),
            ..Default::default()
        })
        .unwrap();
    let req = server.next();
    assert_eq!(req.method, "GET");
    assert_eq!(req.target, "/api/v1/support/queue?errorUuid=err-1");

    let link = client
        .add_support_ticket_link(
            desk_uuid,
            ticket_uuid,
            &CreateSupportTicketLinkRequest {
                kind: "error".to_owned(),
                target_uuid: "err-1".to_owned(),
            },
        )
        .unwrap();
    assert_eq!(link.console_path.as_deref(), Some("/errors/err-1"));
    assert_eq!(link.app_environment_uuid.as_deref(), Some(env_uuid));
    assert!(link.url.is_empty());
    let req = server.next();
    assert_eq!(req.method, "POST");
    assert_eq!(
        req.target,
        format!("/api/v1/support/desks/{desk_uuid}/staff/tickets/{ticket_uuid}/links")
    );

    client
        .delete_support_ticket_link(desk_uuid, ticket_uuid, "lnk-1")
        .unwrap();
    let req = server.next();
    assert_eq!(req.method, "DELETE");
    assert_eq!(
        req.target,
        format!("/api/v1/support/desks/{desk_uuid}/staff/tickets/{ticket_uuid}/links/lnk-1")
    );

    client
        .move_support_ticket_mailbox(
            desk_uuid,
            ticket_uuid,
            &MoveSupportTicketMailboxRequest {
                mailbox_uuid: mailbox_uuid.to_owned(),
            },
        )
        .unwrap();
    let req = server.next();
    assert_eq!(req.method, "PUT");
    assert_eq!(
        req.target,
        format!("/api/v1/support/desks/{desk_uuid}/staff/tickets/{ticket_uuid}/mailbox")
    );

    client
        .link_support_ticket_account(
            desk_uuid,
            ticket_uuid,
            &LinkSupportTicketAccountRequest {
                account_id: account_uuid.to_owned(),
                account_name: Some("Acme".to_owned()),
                environment_uuid: env_uuid.to_owned(),
            },
        )
        .unwrap();
    let req = server.next();
    assert_eq!(req.method, "PUT");
    assert_eq!(
        req.target,
        format!("/api/v1/support/desks/{desk_uuid}/staff/tickets/{ticket_uuid}/account")
    );

    let uploaded = client
        .upload_support_staff_attachment(desk_uuid, "staff.png", b"img")
        .unwrap();
    assert_eq!(uploaded.attachment_uuid, attachment_uuid);
    let req = server.next();
    assert_eq!(req.method, "POST");
    assert_eq!(
        req.target,
        format!("/api/v1/support/desks/{desk_uuid}/staff/attachments")
    );
    assert!(req.body.contains("filename=\"staff.png\""));

    let staff_link = client
        .create_support_staff_attachment_link(
            desk_uuid,
            attachment_uuid,
            &CreateSupportDownloadLinkInput::default(),
        )
        .unwrap();
    assert!(staff_link.url.contains("tok-123"));
    let req = server.next();
    assert_eq!(req.method, "POST");
    assert_eq!(
        req.target,
        format!("/api/v1/support/desks/{desk_uuid}/staff/attachments/{attachment_uuid}/link")
    );

    let requesters = client
        .search_support_requesters(desk_uuid, Some("sam@example.com"))
        .unwrap();
    assert_eq!(requesters.items[0].ticket_count, 3);
    let req = server.next();
    assert_eq!(req.method, "GET");
    assert_eq!(
        req.target,
        format!("/api/v1/support/desks/{desk_uuid}/staff/requesters?email=sam%40example.com")
    );

    let anon = client
        .anonymise_support_staff_requester(desk_uuid, requester_uuid)
        .unwrap();
    assert_eq!(anon.name, "Deleted user");
    let req = server.next();
    assert_eq!(req.method, "POST");
    assert_eq!(
        req.target,
        format!("/api/v1/support/desks/{desk_uuid}/staff/requesters/{requester_uuid}/anonymise")
    );

    let erased = client
        .erase_support_staff_account(desk_uuid, account_uuid)
        .unwrap();
    assert_eq!(erased.erased_tickets, 1);
    let req = server.next();
    assert_eq!(req.method, "DELETE");
    assert_eq!(
        req.target,
        format!("/api/v1/support/desks/{desk_uuid}/staff/accounts/{account_uuid}")
    );

    let downloaded = client
        .download_support_attachment_by_token("tok-123")
        .unwrap();
    assert_eq!(downloaded.content_type, "image/png");
    assert_eq!(
        downloaded.content_disposition.as_deref(),
        Some("attachment; filename=\"shot.png\"")
    );
    assert_eq!(downloaded.bytes, b"png-raw");
    let req = server.next();
    assert_eq!(req.method, "GET");
    assert_eq!(req.target, "/api/v1/support/downloads/tok-123");

    let mut export_zip = Vec::new();
    let written = client
        .download_support_export(desk_uuid, export_uuid, &mut export_zip)
        .unwrap();
    assert_eq!((written, export_zip.as_slice()), (7, b"zip-raw".as_slice()));
    let req = server.next();
    assert_eq!(req.method, "GET");
    assert_eq!(
        req.target,
        format!("/api/v1/support/desks/{desk_uuid}/exports/{export_uuid}?download=true")
    );

    // SF7: PublicMessage.attachments round-trips both when present and when omitted
    let with_att: SupportPublicMessage = serde_json::from_value(json!({
        "messageUuid": "m-1",
        "ticketUuid": ticket_uuid,
        "sequence": 1,
        "authorKind": "requester",
        "authorName": "Sam",
        "sourceSlug": "product",
        "text": "See attached",
        "attachments": [{
            "attachmentUuid": attachment_uuid,
            "filename": "shot.png",
            "contentType": "image/png",
            "sizeBytes": 42,
            "createdAt": "2026-12-20T00:00:00Z"
        }],
        "createdAt": "2026-12-20T00:00:00Z"
    }))
    .unwrap();
    assert_eq!(with_att.attachments.as_ref().unwrap().len(), 1);
    assert_eq!(
        with_att.attachments.as_ref().unwrap()[0].filename,
        "shot.png"
    );

    let without_att: SupportPublicMessage = serde_json::from_value(json!({
        "messageUuid": "m-2",
        "ticketUuid": ticket_uuid,
        "sequence": 2,
        "authorKind": "staff",
        "authorName": "Ops",
        "sourceSlug": "staff",
        "text": "Got it",
        "createdAt": "2026-12-20T00:01:00Z"
    }))
    .unwrap();
    assert!(without_att.attachments.is_none());
    let encoded = serde_json::to_value(&without_att).unwrap();
    assert!(encoded.get("attachments").is_none());
}

#[test]
fn support_sf14_optional_fields_round_trip() {
    let desk: SupportDesk = serde_json::from_value(json!({
        "deskUuid": "desk-1",
        "name": "Main",
        "enabled": true,
        "retentionDays": 365,
        "autoResolveDays": 7,
        "autoCloseDays": 14,
        "heldCount": 3,
        "createdAt": "2026-12-20T00:00:00Z",
        "updatedAt": "2026-12-20T00:00:00Z"
    }))
    .unwrap();
    assert_eq!(desk.held_count, 3);

    let mailbox: SupportMailbox = serde_json::from_value(json!({
        "mailboxUuid": "mb-1",
        "deskUuid": "desk-1",
        "name": "Support",
        "senderName": "Support Team",
        "staffNoticeMode": "all",
        "isDefault": true,
        "heldCount": 2,
        "sources": [{
            "sourceUuid": "src-1",
            "mailboxUuid": "mb-1",
            "sourceSlug": "email",
            "state": "active",
            "heldCount": 2,
            "createdAt": "2026-12-20T00:00:00Z"
        }],
        "createdAt": "2026-12-20T00:00:00Z",
        "updatedAt": "2026-12-20T00:00:00Z"
    }))
    .unwrap();
    assert_eq!(mailbox.held_count, 2);
    assert_eq!(mailbox.sources[0].held_count, 2);

    let ticket: SupportStaffTicket = serde_json::from_value(json!({
        "ticketUuid": "t-1",
        "deskUuid": "desk-1",
        "number": 1,
        "mailboxUuid": "mb-1",
        "sourceSlug": "email",
        "statusSlug": "open",
        "isInternal": false,
        "openedAt": "2026-12-20T00:00:00Z",
        "lastMessageAt": "2026-12-20T00:00:00Z",
        "lastSequence": 1,
        "subject": "Help",
        "hasFailedDelivery": true
    }))
    .unwrap();
    assert!(ticket.has_failed_delivery);

    let queue_item: SupportStaffQueueItem = serde_json::from_value(json!({
        "ticket": ticket,
        "deskName": "Main",
        "mailboxName": "Support",
        "unreadCount": 1,
        "hasFailedDelivery": true
    }))
    .unwrap();
    assert!(queue_item.has_failed_delivery);

    let queue: custd_sdk::ListSupportQueueResponse = serde_json::from_value(json!({
        "items": [queue_item],
        "totalCount": 1,
        "heldCount": 4,
        "heldSourceUuid": "src-1",
        "heldDeskUuid": "desk-1"
    }))
    .unwrap();
    assert_eq!(queue.held_count, 4);
    assert_eq!(queue.held_source_uuid.as_deref(), Some("src-1"));
    assert_eq!(queue.held_desk_uuid.as_deref(), Some("desk-1"));

    let writer: SupportActiveWriter = serde_json::from_value(json!({
        "staffUserUuid": "u-1",
        "authorName": "Alex",
        "kindSlug": "public",
        "updatedAt": "2026-12-20T00:00:00Z"
    }))
    .unwrap();
    assert_eq!(writer.author_name.as_deref(), Some("Alex"));

    let writer_minimal: SupportActiveWriter = serde_json::from_value(json!({
        "staffUserUuid": "u-2",
        "kindSlug": "note",
        "updatedAt": "2026-12-20T00:00:00Z"
    }))
    .unwrap();
    assert_eq!(writer_minimal.author_name, None);
}

#[test]
fn a_support_path_value_that_would_address_another_route_is_refused_before_sending() {
    let server = FakeServer::start(vec![]);
    let staff = CustdClient::new(&server.base_url, "t");
    for value in ["", " ", ".", ".."] {
        let environment = SupportEnvironmentClient::new(&server.base_url, "key", value)
            .get_ticket("t-1", "a-1", None)
            .map(drop);
        let ticket = SupportEnvironmentClient::new(&server.base_url, "key", "e-1")
            .get_ticket(value, "a-1", None)
            .map(drop);
        let desk = staff.get_support_desk_status(value).map(drop);
        let desk_ticket = staff.get_support_staff_ticket("d-1", value).map(drop);
        let staff_email = staff.set_support_ticket_email_staff(value, true).map(drop);
        for refused in [environment, ticket, desk, desk_ticket, staff_email] {
            assert_eq!(refused.unwrap_err().code, "invalid_input", "{value:?}");
        }
    }
}

#[test]
fn works_an_inbox_and_takes_a_reply_back() {
    let staff = fixture_root()["staff"].clone();
    let body = |name: &str| staff[name].to_string();
    let server = FakeServer::start(vec![
        answer(200, &body("staffMembersResponse")),
        answer(200, &body("queueSummaryResponse")),
        answer(200, &body("queueLiveGrantResponse")),
        answer(
            200,
            &staff["staffTicketDetailResponse"]["ticket"].to_string(),
        ),
        answer(202, &body("scheduledReplyResponse")),
        answer(200, &body("scheduledReplyResponse")),
    ]);
    let client = CustdClient::new(&server.base_url, "staff-token");

    assert!(client.list_support_staff().unwrap().items[0].is_you);
    assert_eq!(client.get_support_queue_summary().unwrap().unread, 3);
    assert_eq!(
        client.create_support_queue_live_grant().unwrap().channel,
        "inbox"
    );
    client
        .reopen_support_staff_ticket("desk-1", "ticket-1")
        .unwrap();
    let request: ScheduleSupportStaffReplyRequest =
        serde_json::from_value(json!({ "text": "All fixed.", "resolve": true })).unwrap();
    let held = client
        .schedule_support_staff_reply("desk-1", "ticket-1", &request, "idem-1")
        .unwrap();
    let returned = client
        .cancel_support_scheduled_reply("desk-1", "ticket-1", &held.scheduled_reply_uuid)
        .unwrap();
    assert_eq!(returned.text, "All fixed.");

    let ticket = "/api/v1/support/desks/desk-1/staff/tickets/ticket-1";
    for (method, target) in [
        ("GET", "/api/v1/support/staff".to_string()),
        ("GET", "/api/v1/support/queue/summary".to_string()),
        ("POST", "/api/v1/support/queue/live-grant".to_string()),
        ("POST", format!("{ticket}/reopen")),
        ("POST", format!("{ticket}/scheduled-replies")),
        ("DELETE", format!("{ticket}/scheduled-replies/scheduled-1")),
    ] {
        let sent = server.next();
        assert_eq!((sent.method.as_str(), &sent.target), (method, &target));
        if target.ends_with("/scheduled-replies") {
            let sent_body: Value = serde_json::from_str(&sent.body).unwrap();
            assert_eq!(sent_body["text"], "All fixed.");
            assert_eq!(sent_body["resolve"], true);
        }
    }
}

#[test]
fn sorts_tickets_with_tags_saved_replies_priority_snooze_and_merge() {
    let calls = fixture_root()["staff"]["sortingCalls"].clone();
    let calls = calls.as_array().unwrap();
    let server = FakeServer::start(
        calls
            .iter()
            .map(|call| match call.get("answer") {
                Some(body) => answer(200, &body.to_string()),
                None => answer(204, ""),
            })
            .collect(),
    );
    let client = CustdClient::new(&server.base_url, "staff-token");
    let (d, t) = ("desk-1", "ticket-1");
    let text = SupportSavedReplyRequest {
        title: "Password reset".into(),
        text: "Hi {name}, use the reset link.".into(),
    };

    assert_eq!(client.list_support_tags(d).unwrap().tags[0].ticket_count, 7);
    let name = RenameSupportTagRequest {
        name: "Billing".into(),
    };
    assert_eq!(
        client.rename_support_tag(d, "tag-1", &name).unwrap().name,
        "Billing"
    );
    client.delete_support_tag(d, "tag-1").unwrap();
    let change = ChangeSupportTicketTagsRequest {
        add: vec!["Billing".into()],
        remove: vec!["Old".into()],
    };
    assert_eq!(
        client
            .change_support_ticket_tags(d, t, &change)
            .unwrap()
            .tags
            .len(),
        1
    );
    assert_eq!(
        client.list_support_saved_replies(d).unwrap().saved_replies[0].title,
        text.title
    );
    assert_eq!(
        client
            .create_support_saved_reply(d, &text)
            .unwrap()
            .saved_reply_uuid,
        "reply-1"
    );
    assert_eq!(
        client
            .update_support_saved_reply(d, "reply-1", &text)
            .unwrap()
            .text,
        text.text
    );
    client.delete_support_saved_reply(d, "reply-1").unwrap();
    let priority = SetSupportTicketPriorityRequest {
        priority: "urgent".into(),
    };
    let urgent = client.set_support_ticket_priority(d, t, &priority).unwrap();
    assert_eq!(urgent.priority.as_deref(), Some("urgent"));
    let snooze = SnoozeSupportTicketRequest {
        until: "2026-12-21T09:00:00Z".into(),
    };
    assert!(
        client
            .snooze_support_ticket(d, t, &snooze)
            .unwrap()
            .snoozed_until
            .is_some()
    );
    client.wake_support_ticket(d, t).unwrap();
    let keep = MergeSupportTicketRequest {
        into_ticket_uuid: "ticket-2".into(),
    };
    let merged = client.merge_support_ticket(d, t, &keep).unwrap();
    assert_eq!(merged.merged_into.unwrap().number, 1043);
    assert!(
        client
            .unmerge_support_ticket(d, t)
            .unwrap()
            .merged_into
            .is_none()
    );

    for call in calls {
        let sent = server.next();
        assert_eq!(sent.method, call["method"].as_str().unwrap());
        assert_eq!(
            sent.target,
            format!("/api/v1/support{}", call["path"].as_str().unwrap())
        );
        let body = serde_json::from_str::<Value>(&sent.body).ok();
        assert_eq!(body.as_ref(), call.get("body"));
    }
}

#[test]
fn lists_who_gets_ticket_emails_and_changes_one_person() {
    let body = fixture_root()["staff"]["ticketEmailStaffResponse"].to_string();
    let server = FakeServer::start(vec![answer(200, &body), answer(200, &body)]);
    let client = CustdClient::new(&server.base_url, "staff-token");

    let list = client.list_support_ticket_email_staff().unwrap();
    assert_eq!(list.items[0].email, "priya@example.com");
    assert!(!list.items[0].enabled && list.everyone_turned_off);
    client
        .set_support_ticket_email_staff("user-1", false)
        .unwrap();
    assert!(client.set_support_ticket_email_staff(" ", false).is_err());

    let listed = server.next();
    assert_eq!(listed.method, "GET");
    assert_eq!(listed.target, "/api/v1/support/ticket-emails/staff");
    let changed = server.next();
    assert_eq!(changed.method, "PUT");
    assert_eq!(changed.target, "/api/v1/support/ticket-emails/staff/user-1");
    assert_eq!(
        serde_json::from_str::<Value>(&changed.body).unwrap(),
        json!({ "enabled": false })
    );
}

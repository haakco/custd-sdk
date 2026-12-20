//! Replays contract-fixtures/support-desk.json across all Support Desk client-server, staff/desk,
//! environment server credential, error, and Custd sign-in token helper cases.

mod support;

use custd_sdk::{
    AddSupportMessageRequest, AddSupportStaffNoteRequest, AssignSupportTicketRequest,
    CreateEnvironmentServerCredentialRequest, CreateSupportDeskRequest,
    CreateSupportDownloadLinkInput, CreateSupportMailboxRequest, CustdClient,
    ListSupportQueueOptions, ListSupportTicketsOptions, MarkSupportTicketReadRequest,
    OpenSupportStaffTicketRequest, OpenSupportTicketRequest, ReplySupportStaffTicketRequest,
    ResolveSupportTicketRequest, SaveSupportDraftRequest, SupportAccount, SupportActorUser,
    SupportEnvironmentClient, UpdateEnvironmentServerCredentialRequest,
    UpdateSupportDeskSettingsInput, UpdateSupportMailboxRequest, support_actor_from_sign_in_token,
};
use serde_json::Value;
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
    assert_eq!(
        client
            .get_support_desk_status(desk_uuid)
            .unwrap()
            .failed_delivery_count,
        1
    );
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

from __future__ import annotations

import http.server
import io
import json
import pathlib
import sys
import threading
import unittest
from typing import Any

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1] / "src"))

from custd import (
    CustdClient,
    SupportError,
    SupportSavedReplyRequest,
    download_support_attachment_by_token,
    is_support_unavailable_error,
    support_actor_from_sign_in_token,
)
from custd.transport import AdminStream

FIXTURE = json.loads(
    (pathlib.Path(__file__).resolve().parents[2] / "contract-fixtures" / "support-desk.json").read_text(
        encoding="utf-8"
    )
)


BINARY = b"PK\x03\x04\xff\xfe\x00\x81"


class _SupportFiles(http.server.BaseHTTPRequestHandler):
    def do_GET(self) -> None:
        body, status, length = BINARY, 200, len(BINARY)
        if "/exports/pending" in self.path:
            body = b'{"title":"Conflict","status":409,"detail":"Not ready.","code":"export_not_ready"}'
            status, length = 409, len(body)
        elif "/exports/short" in self.path:
            length += 10
        self.send_response(status)
        self.send_header("Content-Length", str(length))
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, *_: object) -> None:
        return None


class SupportFileDownloadTests(unittest.TestCase):
    """Binary answers through the real transports, which a fake transport cannot prove."""

    def setUp(self) -> None:
        server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), _SupportFiles)
        threading.Thread(target=server.serve_forever, daemon=True).start()
        self.addCleanup(server.server_close)
        self.addCleanup(server.shutdown)
        self.base = f"http://127.0.0.1:{server.server_port}"
        self.support = CustdClient(base_url=self.base, token="staff-token").support

    def test_binary_files_arrive_unchanged(self) -> None:
        archive = io.BytesIO()
        self.assertEqual(self.support.download_export("d1", "e1", archive)["byteSize"], len(BINARY))
        self.assertEqual(archive.getvalue(), BINARY)
        self.assertEqual(self.support.environment("env-1").export_account("acc-1"), BINARY)
        self.assertEqual(download_support_attachment_by_token(self.base, "tok-1"), BINARY)

    def test_a_refused_or_cut_off_export_is_a_support_error(self) -> None:
        for export, code in (("pending", "export_not_ready"), ("short", "unavailable")):
            with self.subTest(export), self.assertRaises(SupportError) as caught:
                self.support.download_export("d1", export, io.BytesIO())
            self.assertEqual(caught.exception.code, code)


class SupportDeskTests(unittest.TestCase):
    def test_client_server_operations(self) -> None:
        ids = FIXTURE["ids"]
        zip_bytes = b"PK\x03\x04support-export"
        recorded: list[tuple[str, str, Any, dict[str, str]]] = []
        responses: list[dict[str, Any]] = [
            {"status": 201, "body": json.dumps(FIXTURE["openTicketResponse"])},
            {"status": 200, "body": json.dumps(FIXTURE["listTicketsResponse"])},
            {"status": 200, "body": json.dumps(FIXTURE["ticketDetailResponse"])},
            {"status": 200, "body": json.dumps(FIXTURE["listMessagesResponse"])},
            {"status": 201, "body": json.dumps(FIXTURE["addMessageResponse"])},
            {"status": 200, "body": json.dumps(FIXTURE["resolveTicketResponse"])},
            {"status": 204, "body": ""},
            {"status": 201, "body": json.dumps(FIXTURE["uploadAttachmentResponse"])},
            {"status": 201, "body": json.dumps(FIXTURE["downloadLinkResponse"])},
            {"status": 200, "body": json.dumps(FIXTURE["eraseAccountResponse"])},
            {"status": 200, "body": json.dumps(FIXTURE["anonymiseRequesterResponse"])},
        ]

        def transport(
            method: str,
            url: str,
            body: Any,
            headers: dict[str, str],
            timeout: float,
        ) -> dict[str, Any]:
            del timeout
            recorded.append((method, url, body, dict(headers)))
            return responses.pop(0)

        client = CustdClient(
            base_url="https://custd.example",
            token="support-token",
            admin_transport=transport,
            admin_stream_transport=lambda *_: AdminStream(200, {}, io.BytesIO(zip_bytes)),
        )
        env = client.support.environment(ids["environmentUuid"])

        opened = env.open_ticket(FIXTURE["openTicketRequest"], idempotency_key="idem-open-1")
        self.assertEqual(opened["ticketUuid"], ids["ticketUuid"])
        self.assertEqual(opened["number"], 1042)

        listed = env.list_tickets(
            account_id=ids["accountId"],
            user_id=ids["requesterId"],
            status="waiting_on_support",
            limit=25,
            cursor="c1",
        )
        self.assertEqual(len(listed["items"]), 1)
        self.assertEqual(listed.get("nextCursor"), "eyJvIjoxfQ")

        detail = env.get_ticket(ids["ticketUuid"], ids["accountId"], user_id=ids["requesterId"])
        self.assertEqual(len(detail["participants"]), 1)
        self.assertEqual(len(detail["links"]), 1)

        messages = env.list_messages(ids["ticketUuid"], ids["accountId"])
        self.assertEqual(len(messages["items"]), 1)
        self.assertNotIn("kindSlug", messages["items"][0])

        added = env.add_message(ids["ticketUuid"], FIXTURE["addMessageRequest"], idempotency_key="idem-msg-1")
        self.assertEqual(added["sequence"], 2)

        resolved = env.resolve_ticket(ids["ticketUuid"], FIXTURE["resolveTicketRequest"])
        self.assertEqual(resolved["statusSlug"], "resolved")

        env.mark_read(ids["ticketUuid"], FIXTURE["markReadRequest"])

        att = env.upload_attachment(ids["accountId"], "screenshot.png", b"png-bytes")
        self.assertEqual(att["attachmentUuid"], ids["attachmentUuid"])

        link = env.create_attachment_link(ids["attachmentUuid"], FIXTURE["createAttachmentLinkRequest"])
        self.assertIn("tok-123", link["url"])

        exported = env.export_account(ids["accountId"])
        self.assertEqual(exported, zip_bytes)

        erased = env.erase_account(ids["accountId"])
        self.assertEqual(erased["erasedTickets"], 1)

        anon = env.anonymise_requester(ids["requesterId"])
        self.assertEqual(anon["name"], "Deleted user")

        self.assertEqual(recorded[0][3].get("Idempotency-Key"), "idem-open-1")
        self.assertEqual(recorded[4][3].get("Idempotency-Key"), "idem-msg-1")
        self.assertIn("multipart/form-data; boundary=", recorded[7][3].get("Content-Type", ""))
        self.assertIsInstance(recorded[7][2], bytes)
        self.assertIn(b'name="accountId"', recorded[7][2])
        self.assertIn(b'filename="screenshot.png"', recorded[7][2])

    def test_staff_operations_and_environment_server_credentials(self) -> None:
        ids = FIXTURE["ids"]
        staff = FIXTURE["staff"]
        env_creds = FIXTURE["environmentServerCredentials"]
        responses: list[dict[str, Any]] = [
            {"status": 200, "body": json.dumps(staff["listDesksResponse"])},
            {"status": 201, "body": json.dumps(staff["createDeskResponse"])},
            {"status": 200, "body": json.dumps(staff["listQueueResponse"])},
            {"status": 200, "body": json.dumps(staff["deskSettingsResponse"])},
            {"status": 200, "body": json.dumps(staff["deskSettingsResponse"])},
            {"status": 200, "body": json.dumps(staff["deskStatusResponse"])},
            {"status": 200, "body": json.dumps(staff["listMailboxesResponse"])},
            {"status": 201, "body": json.dumps(staff["mailbox"])},
            {"status": 200, "body": json.dumps(staff["mailbox"])},
            {"status": 201, "body": json.dumps(FIXTURE["openTicketResponse"])},
            {"status": 200, "body": json.dumps(staff["staffTicketDetailResponse"])},
            {"status": 201, "body": json.dumps(staff["staffReplyMessage"])},
            {"status": 201, "body": json.dumps(staff["staffNoteMessage"])},
            {"status": 200, "body": json.dumps(staff["staffTicket"])},
            {"status": 200, "body": json.dumps(staff["staffTicket"])},
            {"status": 200, "body": json.dumps(staff["staffDraft"])},
            {"status": 204, "body": ""},
            {"status": 200, "body": json.dumps(staff["retryDeliveryResponse"])},
            {"status": 201, "body": json.dumps(staff["exportResponse"])},
            {"status": 200, "body": json.dumps(staff["exportResponse"])},
            {"status": 200, "body": json.dumps(env_creds["listResponse"])},
            {"status": 201, "body": json.dumps(env_creds["createResponse"])},
            {"status": 200, "body": json.dumps(env_creds["updateResponse"])},
            {"status": 204, "body": ""},
        ]

        def transport(
            method: str,
            url: str,
            body: Any,
            headers: dict[str, str],
            timeout: float,
        ) -> dict[str, Any]:
            del method, url, body, headers, timeout
            return responses.pop(0)

        client = CustdClient(base_url="https://custd.example", token="staff-token", admin_transport=transport)
        self.assertEqual(len(client.support.list_desks()["items"]), 1)
        self.assertEqual(client.support.create_desk(staff["createDeskRequest"])["desk"]["deskUuid"], ids["deskUuid"])
        self.assertEqual(len(client.support.list_queue(view="waiting", query="backups")["items"]), 1)
        self.assertEqual(len(client.support.get_desk_settings(ids["deskUuid"])["environmentNoticeStaff"]), 1)
        self.assertEqual(
            client.support.update_desk_settings(ids["deskUuid"], staff["updateDeskSettingsRequest"])["desk"][
                "deskUuid"
            ],
            ids["deskUuid"],
        )
        status = client.support.get_desk_status(ids["deskUuid"])
        self.assertEqual(status["failedDeliveryCount"], 1)
        self.assertEqual(status["usageToday"]["emailsSent"], 25)
        self.assertEqual(status["fairUseCaps"]["maxEmailsPerDay"], 5000)
        self.assertEqual(len(client.support.list_mailboxes(ids["deskUuid"])["items"]), 1)
        self.assertEqual(
            client.support.create_mailbox(ids["deskUuid"], staff["createMailboxRequest"])["mailboxUuid"],
            ids["mailboxUuid"],
        )
        self.assertEqual(
            client.support.update_mailbox(ids["deskUuid"], ids["mailboxUuid"], staff["updateMailboxRequest"])[
                "mailboxUuid"
            ],
            ids["mailboxUuid"],
        )
        self.assertEqual(
            client.support.open_staff_ticket(
                ids["deskUuid"], staff["openStaffTicketRequest"], idempotency_key="idem-staff-open"
            )["ticketUuid"],
            ids["ticketUuid"],
        )
        self.assertEqual(len(client.support.get_staff_ticket(ids["deskUuid"], ids["ticketUuid"])["messages"]), 2)
        self.assertEqual(
            client.support.reply_staff_ticket(
                ids["deskUuid"],
                ids["ticketUuid"],
                staff["replyStaffTicketRequest"],
                idempotency_key="idem-staff-reply",
            )["kindSlug"],
            "public",
        )
        self.assertEqual(
            client.support.add_staff_note(
                ids["deskUuid"],
                ids["ticketUuid"],
                staff["addStaffNoteRequest"],
                idempotency_key="idem-staff-note",
            )["kindSlug"],
            "note",
        )
        self.assertEqual(
            client.support.assign_ticket(ids["deskUuid"], ids["ticketUuid"], staff["assignTicketRequest"])[
                "ticketUuid"
            ],
            ids["ticketUuid"],
        )
        self.assertEqual(
            client.support.resolve_staff_ticket(ids["deskUuid"], ids["ticketUuid"])["ticketUuid"],
            ids["ticketUuid"],
        )
        self.assertEqual(
            client.support.save_draft(ids["deskUuid"], ids["ticketUuid"], staff["saveDraftRequest"])["kindSlug"],
            "public",
        )
        client.support.delete_draft(ids["deskUuid"], ids["ticketUuid"], kind="note")
        self.assertEqual(
            client.support.retry_delivery(ids["deskUuid"], ids["deliveryUuid"])["deliveryUuid"],
            ids["deliveryUuid"],
        )
        self.assertEqual(client.support.create_export(ids["deskUuid"])["exportUuid"], ids["exportUuid"])
        self.assertEqual(client.support.get_export(ids["deskUuid"], ids["exportUuid"])["status"], "ready")

        # Environment server credentials (P0d)
        creds = client.admin.auth_projects.list_environment_server_credentials(ids["environmentUuid"])
        self.assertEqual(len(creds["credentials"]), 1)
        created = client.admin.auth_projects.create_environment_server_credential(
            ids["environmentUuid"], env_creds["createRequest"]
        )
        self.assertEqual(created["clientSecret"], "sec-once-only")
        updated = client.admin.auth_projects.update_environment_server_credential(
            ids["environmentUuid"], ids["clientId"], env_creds["updateRequest"]
        )
        self.assertEqual(updated["services"], ["support", "files"])
        client.admin.auth_projects.delete_environment_server_credential(ids["environmentUuid"], ids["clientId"])

    def test_errors_and_sign_in_token_helper(self) -> None:
        ids = FIXTURE["ids"]
        for name, tc in FIXTURE["errors"].items():
            headers: dict[str, str] = {}
            if tc.get("retryAfterSeconds"):
                headers["Retry-After"] = str(tc["retryAfterSeconds"])

            def make_transport(status: int, body: Any, resp_headers: dict[str, str]) -> Any:
                def _transport(
                    method: str,
                    url: str,
                    req_body: Any,
                    req_headers: dict[str, str],
                    timeout: float,
                ) -> dict[str, Any]:
                    del method, url, req_body, req_headers, timeout
                    return {"status": status, "body": json.dumps(body), "headers": resp_headers}

                return _transport

            client = CustdClient(
                base_url="https://custd.example",
                token="tok",
                admin_transport=make_transport(tc["status"], tc["body"], headers),
            )
            with self.assertRaises(SupportError, msg=name) as ctx:
                client.support.environment(ids["environmentUuid"]).open_ticket(
                    FIXTURE["openTicketRequest"], idempotency_key=f"idem-{name}"
                )
            err = ctx.exception
            self.assertEqual(err.code, tc["expectedCode"])
            self.assertEqual(err.unavailable, tc["expectedUnavailable"])
            self.assertEqual(is_support_unavailable_error(err), tc["expectedUnavailable"])
            if tc.get("retryAfterSeconds"):
                self.assertEqual(err.retry_after_seconds, tc["retryAfterSeconds"])
            if tc["expectedCode"] == "ticket_changed":
                self.assertEqual(err.current_last_sequence, 3)
                self.assertEqual(len(err.newer_messages), 1)

        # Transport error -> unavailable=True
        def broken_transport(*_args: Any, **_kwargs: Any) -> dict[str, Any]:
            raise OSError("connection refused")

        broken_client = CustdClient(base_url="https://custd.example", token="tok", admin_transport=broken_transport)
        with self.assertRaises(SupportError) as ctx:
            broken_client.support.environment(ids["environmentUuid"]).list_tickets(account_id=ids["accountId"])
        self.assertTrue(ctx.exception.unavailable)

        # Sign-in token helper tests (S4 proof)
        tokens = FIXTURE["signInTokens"]
        valid = support_actor_from_sign_in_token(
            f"Bearer {tokens['validMatching']['token']}", tokens["validMatching"]["expectedEnvironmentUuid"]
        )
        self.assertEqual(valid["account"], tokens["validMatching"]["expectedAccount"])
        self.assertEqual(valid["user"], tokens["validMatching"]["expectedUser"])

        alt = support_actor_from_sign_in_token(
            tokens["validAlternateClaims"]["token"], tokens["validAlternateClaims"]["expectedEnvironmentUuid"]
        )
        self.assertEqual(alt["account"], tokens["validAlternateClaims"]["expectedAccount"])
        self.assertEqual(alt["user"], tokens["validAlternateClaims"]["expectedUser"])

        with self.assertRaises(ValueError):
            support_actor_from_sign_in_token(
                tokens["mismatchedEnvironment"]["token"], tokens["mismatchedEnvironment"]["expectedEnvironmentUuid"]
            )
        with self.assertRaises(ValueError):
            support_actor_from_sign_in_token(
                tokens["missingEnvironment"]["token"], tokens["missingEnvironment"]["expectedEnvironmentUuid"]
            )
        with self.assertRaises(ValueError):
            support_actor_from_sign_in_token(
                tokens["missingAccount"]["token"], tokens["missingAccount"]["expectedEnvironmentUuid"]
            )
        with self.assertRaises(ValueError):
            support_actor_from_sign_in_token("not-a-jwt", ids["environmentUuid"])

    def test_sf8_routes_and_sf7_public_message_attachments(self) -> None:
        ids = FIXTURE["ids"]
        staff = FIXTURE["staff"]
        recorded: list[tuple[str, str, Any, dict[str, str]]] = []
        desk_env = {
            "deskUuid": ids["deskUuid"],
            "environmentUuid": ids["environmentUuid"],
            "appName": "Billing",
            "createdAt": "2026-12-21T00:00:00Z",
            "updatedAt": "2026-12-21T00:00:00Z",
        }
        source = {
            "sourceUuid": "src-1",
            "mailboxUuid": ids["mailboxUuid"],
            "sourceSlug": "email",
            "state": "active",
            "createdAt": "2026-12-21T00:00:00Z",
            "intakeAddress": "help@inbound.example",
            "testVerified": False,
        }
        ticket_link = {
            "kind": "error_issue",
            "id": "err-1",
            "linkUuid": "lnk-1",
            "appEnvironmentUuid": ids["environmentUuid"],
            "consolePath": "/errors/err-1",
        }
        msg_with_att = {
            **FIXTURE["addMessageResponse"],
            "attachments": [FIXTURE["uploadAttachmentResponse"]],
        }
        held_mail = {
            "openedCount": 1,
            "failedCount": 2,
            "failures": [
                {"inboundUuid": "in-1", "code": "rate_limited", "message": "Too many emails"},
                {"inboundUuid": "in-2", "message": "Try again"},
            ],
        }
        responses: list[dict[str, Any]] = [
            {"status": 200, "body": json.dumps({"items": [desk_env]})},
            {"status": 200, "body": json.dumps(desk_env)},
            {"status": 204, "body": ""},
            {"status": 201, "body": json.dumps(source)},
            {"status": 204, "body": ""},
            {
                "status": 202,
                "body": json.dumps(
                    {
                        "sourceUuid": "src-1",
                        "sentTo": "ops@example.com",
                        "messageId": "msg-test-1",
                        "sentAt": "2026-12-21T00:00:00Z",
                    }
                ),
            },
            {"status": 200, "body": json.dumps({**held_mail, "tickets": [staff["staffTicket"]]})},
            {"status": 200, "body": json.dumps(staff["listQueueResponse"])},
            {"status": 201, "body": json.dumps(ticket_link)},
            {"status": 204, "body": ""},
            {"status": 200, "body": json.dumps(staff["staffTicket"])},
            {"status": 200, "body": json.dumps(staff["staffTicket"])},
            {"status": 201, "body": json.dumps(FIXTURE["uploadAttachmentResponse"])},
            {"status": 201, "body": json.dumps(FIXTURE["downloadLinkResponse"])},
            {
                "status": 200,
                "body": json.dumps({"items": [{"requester": FIXTURE["anonymiseRequesterResponse"], "ticketCount": 2}]}),
            },
            {"status": 200, "body": json.dumps(FIXTURE["anonymiseRequesterResponse"])},
            {"status": 200, "body": json.dumps(FIXTURE["eraseAccountResponse"])},
            {"status": 201, "body": json.dumps(msg_with_att)},
        ]

        def transport(method: str, url: str, body: Any, headers: dict[str, str], timeout: float) -> dict[str, Any]:
            del timeout
            recorded.append((method, url, body, dict(headers)))
            return responses.pop(0)

        def stream(method: str, url: str, headers: dict[str, str], timeout: float) -> AdminStream:
            del timeout
            recorded.append((method, url, None, dict(headers)))
            return AdminStream(200, {"content-type": "application/zip"}, io.BytesIO(b"PK\x03\x04desk-export"))

        client = CustdClient(
            base_url="https://custd.example",
            token="staff-token",
            admin_transport=transport,
            admin_stream_transport=stream,
        )
        d = ids["deskUuid"]
        e = ids["environmentUuid"]
        m = ids["mailboxUuid"]
        t = ids["ticketUuid"]
        a = ids["attachmentUuid"]

        self.assertEqual(client.support.list_desk_environments(d)["items"][0]["appName"], "Billing")
        self.assertEqual(client.support.connect_desk_environment(d, e, {"appName": "Billing"})["environmentUuid"], e)
        client.support.disconnect_desk_environment(d, e)
        self.assertEqual(client.support.add_mailbox_source(d, m, {"sourceSlug": "email"})["sourceUuid"], "src-1")
        client.support.delete_mailbox_source(d, "src-1")
        self.assertEqual(
            client.support.test_mailbox_source(d, "src-1", {"forwardEmail": "ops@example.com"})["messageId"],
            "msg-test-1",
        )
        opened = client.support.open_held_mailbox_mail(d, "src-1")
        self.assertEqual((opened["failedCount"], opened["failures"]), (2, held_mail["failures"]))
        self.assertEqual(len(client.support.list_queue(error_uuid="err-1")["items"]), 1)
        self.assertEqual(
            client.support.add_ticket_link(d, t, {"kind": "error_issue", "targetUuid": "err-1"})["linkUuid"],
            "lnk-1",
        )
        client.support.delete_ticket_link(d, t, "lnk-1")
        self.assertEqual(client.support.move_ticket_mailbox(d, t, {"mailboxUuid": m})["ticketUuid"], t)
        self.assertEqual(
            client.support.link_ticket_account(
                d, t, {"environmentUuid": e, "accountId": ids["accountId"], "accountName": "Acme"}
            )["ticketUuid"],
            t,
        )
        self.assertEqual(client.support.upload_staff_attachment(d, "note.txt", b"hello")["attachmentUuid"], a)
        self.assertIn(
            "tok-123",
            client.support.create_staff_attachment_link(d, a, FIXTURE["createAttachmentLinkRequest"])["url"],
        )
        self.assertEqual(client.support.search_requesters(d, email="ada@example.com")["items"][0]["ticketCount"], 2)
        self.assertEqual(client.support.anonymise_staff_requester(d, "req-1")["name"], "Deleted user")
        self.assertEqual(client.support.erase_staff_account(d, "acc-uuid-1")["erasedTickets"], 1)
        archive = io.BytesIO()
        self.assertEqual(client.support.download_export(d, ids["exportUuid"], archive)["byteSize"], 15)
        self.assertEqual(archive.getvalue(), b"PK\x03\x04desk-export")
        added = client.support.environment(e).add_message(t, FIXTURE["addMessageRequest"], idempotency_key="idem-sf7")
        self.assertEqual(added["attachments"][0]["attachmentUuid"], a)

        dl_recorded: list[tuple[str, str, dict[str, str]]] = []

        def dl_transport(method: str, url: str, body: Any, headers: dict[str, str], timeout: float) -> dict[str, Any]:
            del body, timeout
            dl_recorded.append((method, url, dict(headers)))
            return {"status": 200, "body": b"png-bytes"}

        self.assertEqual(
            download_support_attachment_by_token("https://custd.example", "tok-123", transport=dl_transport),
            b"png-bytes",
        )
        self.assertEqual(dl_recorded[0][0], "GET")
        self.assertEqual(dl_recorded[0][1], "https://custd.example/api/v1/support/downloads/tok-123")
        self.assertNotIn("Authorization", dl_recorded[0][2])

        base = f"https://custd.example/api/v1/support/desks/{d}"
        self.assertEqual((recorded[0][0], recorded[0][1]), ("GET", f"{base}/environments"))
        self.assertEqual((recorded[1][0], recorded[1][1]), ("PUT", f"{base}/environments/{e}"))
        self.assertEqual((recorded[2][0], recorded[2][1]), ("DELETE", f"{base}/environments/{e}"))
        self.assertEqual((recorded[3][0], recorded[3][1]), ("POST", f"{base}/mailboxes/{m}/sources"))
        self.assertEqual((recorded[4][0], recorded[4][1]), ("DELETE", f"{base}/sources/src-1"))
        self.assertEqual((recorded[5][0], recorded[5][1]), ("POST", f"{base}/sources/src-1/test"))
        self.assertEqual((recorded[6][0], recorded[6][1]), ("POST", f"{base}/sources/src-1/open-held"))
        self.assertEqual(
            (recorded[7][0], recorded[7][1]),
            ("GET", "https://custd.example/api/v1/support/queue?errorUuid=err-1"),
        )
        self.assertEqual((recorded[8][0], recorded[8][1]), ("POST", f"{base}/staff/tickets/{t}/links"))
        self.assertEqual((recorded[9][0], recorded[9][1]), ("DELETE", f"{base}/staff/tickets/{t}/links/lnk-1"))
        self.assertEqual((recorded[10][0], recorded[10][1]), ("PUT", f"{base}/staff/tickets/{t}/mailbox"))
        self.assertEqual((recorded[11][0], recorded[11][1]), ("PUT", f"{base}/staff/tickets/{t}/account"))
        self.assertEqual((recorded[12][0], recorded[12][1]), ("POST", f"{base}/staff/attachments"))
        self.assertNotIn(b'name="accountId"', recorded[12][2])
        self.assertIn(b'filename="note.txt"', recorded[12][2])
        self.assertEqual((recorded[13][0], recorded[13][1]), ("POST", f"{base}/staff/attachments/{a}/link"))
        self.assertEqual(
            (recorded[14][0], recorded[14][1]),
            ("GET", f"{base}/staff/requesters?email=ada%40example.com"),
        )
        self.assertEqual((recorded[15][0], recorded[15][1]), ("POST", f"{base}/staff/requesters/req-1/anonymise"))
        self.assertEqual((recorded[16][0], recorded[16][1]), ("DELETE", f"{base}/staff/accounts/acc-uuid-1"))
        self.assertEqual(
            (recorded[17][0], recorded[17][1]),
            ("GET", f"{base}/exports/{ids['exportUuid']}?download=true"),
        )

    def test_inbox_calls(self) -> None:
        recorded: list[tuple[str, str, Any]] = []
        staff = FIXTURE["staff"]
        api = "https://custd.example/api/v1/support"
        ticket = f"{api}/desks/desk-1/staff/tickets/ticket-1"
        answers = {
            f"{api}/staff": staff["staffMembersResponse"],
            f"{api}/queue/summary": staff["queueSummaryResponse"],
            f"{api}/queue/live-grant": staff["queueLiveGrantResponse"],
            f"{ticket}/reopen": {"ticketUuid": "ticket-1"},
            f"{ticket}/scheduled-replies": staff["scheduledReplyResponse"],
            f"{ticket}/scheduled-replies/scheduled-1": staff["scheduledReplyResponse"],
        }

        def transport(method: str, url: str, body: Any, headers: dict[str, str], timeout: float) -> dict[str, Any]:
            del headers, timeout
            recorded.append((method, url, body))
            return {"status": 200, "body": json.dumps(answers[url])}

        support = CustdClient(base_url="https://custd.example", token="staff-token", admin_transport=transport).support
        self.assertTrue(support.list_staff()["items"][0]["isYou"])
        self.assertEqual(support.get_queue_summary()["unread"], 3)
        self.assertEqual(support.create_queue_live_grant()["channel"], "inbox")
        self.assertEqual(support.reopen_staff_ticket("desk-1", "ticket-1")["ticketUuid"], "ticket-1")
        held = support.schedule_staff_reply(
            "desk-1", "ticket-1", {"text": "All fixed.", "resolve": True}, idempotency_key="idem-1"
        )
        returned = support.cancel_scheduled_reply("desk-1", "ticket-1", held["scheduledReplyUuid"])
        self.assertEqual(returned["text"], "All fixed.")
        with self.assertRaises(ValueError):
            support.cancel_scheduled_reply("desk-1", "ticket-1", " ")
        self.assertEqual(
            recorded,
            [
                ("GET", f"{api}/staff", None),
                ("GET", f"{api}/queue/summary", None),
                ("POST", f"{api}/queue/live-grant", None),
                ("POST", f"{ticket}/reopen", None),
                ("POST", f"{ticket}/scheduled-replies", {"text": "All fixed.", "resolve": True}),
                ("DELETE", f"{ticket}/scheduled-replies/scheduled-1", None),
            ],
        )

    def test_sorting_calls(self) -> None:
        calls = FIXTURE["staff"]["sortingCalls"]
        sent: list[dict[str, Any]] = []

        def transport(method: str, url: str, body: Any, headers: dict[str, str], timeout: float) -> dict[str, Any]:
            del headers, timeout
            answer = calls[len(sent)].get("answer")
            path = url.removeprefix("https://custd.example/api/v1/support")
            sent.append({"method": method, "path": path} | ({} if body is None else {"body": body}))
            return {"status": 204, "body": ""} if answer is None else {"status": 200, "body": json.dumps(answer)}

        support = CustdClient(base_url="https://custd.example", token="staff-token", admin_transport=transport).support
        at = ("desk-1", "ticket-1")
        self.assertEqual(support.list_tags("desk-1")["tags"][0]["ticketCount"], 7)
        self.assertEqual(support.rename_tag("desk-1", "tag-1", {"name": "Billing"})["name"], "Billing")
        support.delete_tag("desk-1", "tag-1")
        self.assertEqual(len(support.change_ticket_tags(*at, {"add": ["Billing"], "remove": ["Old"]})["tags"]), 1)
        self.assertEqual(support.list_saved_replies("desk-1")["savedReplies"][0]["title"], "Password reset")
        text: SupportSavedReplyRequest = {"title": "Password reset", "text": "Hi {name}, use the reset link."}
        self.assertEqual(support.create_saved_reply("desk-1", text)["savedReplyUuid"], "reply-1")
        self.assertEqual(support.update_saved_reply("desk-1", "reply-1", text)["text"], text["text"])
        support.delete_saved_reply("desk-1", "reply-1")
        self.assertEqual(support.set_ticket_priority(*at, {"priority": "urgent"}).get("priority"), "urgent")
        self.assertTrue(support.snooze_ticket(*at, {"until": "2026-12-21T09:00:00Z"}).get("snoozedUntil"))
        support.wake_ticket(*at)
        merged = support.merge_ticket(*at, {"intoTicketUuid": "ticket-2"}).get("mergedInto")
        self.assertEqual(merged and merged["number"], 1043)
        self.assertNotIn("mergedInto", support.unmerge_ticket(*at))
        self.assertEqual(sent, [{k: v for k, v in call.items() if k != "answer"} for call in calls])
        with self.assertRaises(ValueError):
            support.wake_ticket("desk-1", " ")

    def test_ticket_email_staff(self) -> None:
        recorded: list[tuple[str, str, Any]] = []

        def transport(method: str, url: str, body: Any, headers: dict[str, str], timeout: float) -> dict[str, Any]:
            del headers, timeout
            recorded.append((method, url, body))
            return {"status": 200, "body": json.dumps(FIXTURE["staff"]["ticketEmailStaffResponse"])}

        client = CustdClient(base_url="https://custd.example", token="staff-token", admin_transport=transport)
        self.assertFalse(client.support.list_ticket_email_staff()["items"][0]["enabled"])
        self.assertTrue(client.support.set_ticket_email_staff("user-1", False)["everyoneTurnedOff"])
        with self.assertRaises(ValueError):
            client.support.set_ticket_email_staff(" ", False)
        base = "https://custd.example/api/v1/support/ticket-emails/staff"
        self.assertEqual(recorded, [("GET", base, None), ("PUT", f"{base}/user-1", {"enabled": False})])

    def test_replace_server_credentials_and_sf14_fields(self) -> None:
        ids = FIXTURE["ids"]
        staff = FIXTURE["staff"]
        recorded: list[tuple[str, str, Any]] = []
        replaced_app = {
            "clientId": "srv-new-app",
            "clientSecret": "sec-new-app",
            "scope": "apps.audit.write apps.usage.write",
            "app": "done-when",
            "environmentId": ids["environmentUuid"],
            "services": ["audit", "usage"],
            "scopes": ["apps.audit.write", "apps.usage.write"],
        }
        replaced_env = {
            "clientId": "srv-new-env",
            "clientSecret": "sec-new-env",
            "scope": "support.read",
            "environmentId": ids["environmentUuid"],
            "services": ["support"],
            "scopes": ["support.read"],
        }
        sf14_queue = {
            **staff["listQueueResponse"],
            "heldCount": 5,
            "heldSourceUuid": "src-held-1",
            "heldDeskUuid": ids["deskUuid"],
            "items": [
                {
                    **staff["listQueueResponse"]["items"][0],
                    "hasFailedDelivery": True,
                    "ticket": {
                        **staff["listQueueResponse"]["items"][0]["ticket"],
                        "hasFailedDelivery": True,
                    },
                }
            ],
        }
        sf14_detail = {
            **staff["staffTicketDetailResponse"],
            "activeWriters": [
                {
                    "staffUserUuid": "staff-1",
                    "kindSlug": "public",
                    "updatedAt": "2026-12-21T00:00:00Z",
                    "authorName": "Ada Lovelace",
                }
            ],
        }
        sf14_desks = {"items": [{**staff["listDesksResponse"]["items"][0], "heldCount": 3}]}
        sf14_mailboxes = {
            "items": [
                {
                    **staff["listMailboxesResponse"]["items"][0],
                    "heldCount": 2,
                    "sources": [
                        {
                            "sourceUuid": "src-held-1",
                            "mailboxUuid": ids["mailboxUuid"],
                            "sourceSlug": "email",
                            "state": "active",
                            "createdAt": "2026-12-21T00:00:00Z",
                            "heldCount": 2,
                        }
                    ],
                }
            ]
        }
        responses: list[dict[str, Any]] = [
            {"status": 200, "body": json.dumps(replaced_app)},
            {"status": 200, "body": json.dumps(replaced_env)},
            {"status": 200, "body": json.dumps(sf14_queue)},
            {"status": 200, "body": json.dumps(sf14_detail)},
            {"status": 200, "body": json.dumps(sf14_desks)},
            {"status": 200, "body": json.dumps(sf14_mailboxes)},
        ]

        def transport(method: str, url: str, body: Any, headers: dict[str, str], timeout: float) -> dict[str, Any]:
            del headers, timeout
            recorded.append((method, url, body))
            return responses.pop(0)

        client = CustdClient(base_url="https://custd.example", token="staff-token", admin_transport=transport)
        app_cred = client.admin.auth_projects.replace_app_server_credential("done-when", "srv-old-app")
        self.assertEqual(app_cred["clientId"], "srv-new-app")
        self.assertEqual(app_cred["clientSecret"], "sec-new-app")

        env_cred = client.admin.auth_projects.replace_environment_server_credential(
            ids["environmentUuid"], "srv-old-env"
        )
        self.assertEqual(env_cred["clientId"], "srv-new-env")
        self.assertEqual(env_cred["services"], ["support"])

        queue = client.support.list_queue()
        self.assertEqual(queue.get("heldCount"), 5)
        self.assertEqual(queue.get("heldSourceUuid"), "src-held-1")
        self.assertEqual(queue.get("heldDeskUuid"), ids["deskUuid"])
        self.assertTrue(queue["items"][0].get("hasFailedDelivery"))
        self.assertTrue(queue["items"][0]["ticket"].get("hasFailedDelivery"))

        detail = client.support.get_staff_ticket(ids["deskUuid"], ids["ticketUuid"])
        self.assertEqual(detail["activeWriters"][0].get("authorName"), "Ada Lovelace")

        desks = client.support.list_desks()
        self.assertEqual(desks["items"][0].get("heldCount"), 3)

        mailboxes = client.support.list_mailboxes(ids["deskUuid"])
        self.assertEqual(mailboxes["items"][0].get("heldCount"), 2)
        self.assertEqual(mailboxes["items"][0]["sources"][0].get("heldCount"), 2)

        self.assertEqual(
            recorded[:2],
            [
                (
                    "POST",
                    "https://custd.example/api/v1/admin/apps/done-when/server-credentials/srv-old-app/replace",
                    None,
                ),
                (
                    "POST",
                    f"https://custd.example/api/v1/admin/environments/{ids['environmentUuid']}/server-credentials/srv-old-env/replace",
                    None,
                ),
            ],
        )


if __name__ == "__main__":
    unittest.main()

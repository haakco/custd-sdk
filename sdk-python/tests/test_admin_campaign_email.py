"""Campaign email SDK calls recorded from the typed API contract."""

import http.server
import json
import sys
import threading
import unittest
from pathlib import Path
from typing import Any

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

from custd import (
    CampaignAudienceList,
    CampaignAudienceListCreateRequest,
    CampaignAudienceListResponse,
    CampaignAudienceSegmentDraft,
    CampaignContactCSVImportError,
    CampaignContactEvent,
    CampaignContactField,
    CampaignContactProfileUpdate,
    CampaignCRMConnectorRequest,
    CampaignCRMSyncRequest,
    CampaignEmailAddressCheckRequest,
    CampaignInboundEmailDomainCreateRequest,
    CampaignInboundEmailEraseRequest,
    CampaignJourneyDraft,
    CampaignLeadScoreRuleRequest,
    CampaignMessageArchiveEraseRequest,
    CampaignSignupForm,
    CampaignSignupFormRequest,
    CampaignTrackingSettingsRequest,
    CustdClient,
)


class RecordingTransport:
    def __init__(self, body: dict[str, Any], status: int = 200) -> None:
        self.body = body
        self.status = status
        self.calls: list[tuple[str, str, dict[str, Any] | None, dict[str, str]]] = []

    def __call__(
        self,
        method: str,
        url: str,
        payload: dict[str, Any] | None,
        headers: dict[str, str],
        timeout: float,
    ) -> dict[str, Any]:
        self.calls.append((method, url, payload, headers))
        return {"status": self.status, "body": "" if self.status == 204 else json.dumps(self.body)}


class CampaignMessageArchiveExportTest(unittest.TestCase):
    def test_export_returns_the_json_lines_as_sent(self) -> None:
        lines = b'{"deliveryUuid":"d-1"}\n{"deliveryUuid":"d-2"}\n'
        calls: list[tuple[str, str]] = []

        def transport(method: str, url: str, *_: object) -> dict[str, Any]:
            calls.append((method, url))
            return {"status": 200, "body": lines}

        client = CustdClient(base_url="https://custd.example", token="tenant-admin", admin_transport=transport)
        exported = client.admin.campaign_email.export_message_archives("agency store", recipient="a@example.test")

        self.assertEqual(lines, exported)
        url = "https://custd.example/api/v1/campaign-email/archives/agency%20store/export?recipient=a%40example.test"
        self.assertEqual([("GET", url)], calls)


class CampaignSignupFormTest(unittest.TestCase):
    def test_get_and_set_use_the_tenant_route_and_typed_fields(self) -> None:
        transport = RecordingTransport({"enabled": True, "url": "https://custd.example/signup?t=token"})
        client = CustdClient(base_url="https://custd.example", token="tenant-admin", admin_transport=transport)
        forms = client.admin.campaign_email

        form: CampaignSignupForm = forms.get_signup_form("agency store/001")
        self.assertEqual({"enabled": True, "url": "https://custd.example/signup?t=token"}, form)

        transport.body = {"enabled": False}
        request: CampaignSignupFormRequest = {"enabled": False}
        disabled = forms.set_signup_form("agency store/001", request)
        self.assertEqual({"enabled": False}, disabled)

        path = "https://custd.example/api/v1/campaign-email/signup-forms/agency%20store%2F001"
        self.assertEqual(
            [
                ("GET", path, None, "Bearer tenant-admin"),
                ("PUT", path, {"enabled": False}, "Bearer tenant-admin"),
            ],
            [(method, url, payload, headers["Authorization"]) for method, url, payload, headers in transport.calls],
        )


class CampaignAudienceListTest(unittest.TestCase):
    def test_list_and_create_use_the_tenant_route_and_typed_fields(self) -> None:
        transport = RecordingTransport(
            {
                "lists": [
                    {
                        "createdAt": "2026-12-02T10:00:00Z",
                        "name": "Product News",
                        "signupUrl": "https://custd.example/signup/list-1",
                        "uuid": "list-1",
                    }
                ]
            }
        )
        client = CustdClient(base_url="https://custd.example", token="tenant-admin", admin_transport=transport)
        audience_lists = client.admin.campaign_email

        lists: CampaignAudienceListResponse = audience_lists.list_audience_lists("agency store/001")
        self.assertEqual("Product News", lists["lists"][0]["name"])
        self.assertEqual("https://custd.example/signup/list-1", lists["lists"][0]["signupUrl"])

        transport.body = {
            "createdAt": "2026-12-02T10:00:00Z",
            "name": "Product News",
            "uuid": "list-1",
        }
        request: CampaignAudienceListCreateRequest = {"name": "Product News"}
        created: CampaignAudienceList = audience_lists.create_audience_list("agency store/001", request)
        self.assertEqual("list-1", created["uuid"])

        path = "https://custd.example/api/v1/campaign-email/audience-lists/agency%20store%2F001"
        self.assertEqual(
            [
                ("GET", path, None, "Bearer tenant-admin"),
                ("POST", path, {"name": "Product News"}, "Bearer tenant-admin"),
            ],
            [(method, url, payload, headers["Authorization"]) for method, url, payload, headers in transport.calls],
        )


class CampaignContactTest(unittest.TestCase):
    def test_contact_operations_preserve_company_scope_and_explicit_values(self) -> None:
        field: CampaignContactField = {"key": "subscribed", "label": "Subscribed", "type": "boolean"}
        transport = RecordingTransport({"fields": [field]})
        client = CustdClient(base_url="https://custd.example", token="tenant-admin", admin_transport=transport)
        contacts = client.admin.campaign_email
        company = "agency store/001"
        profile_id = "0193dcde-33e0-710a-a507-55fc9a4c142b"
        profile: CampaignContactProfileUpdate = {
            "email": "sample@example.test",
            "values": [{"key": "subscribed", "boolean": False}, {"key": "score", "integer": 0}],
        }
        self.assertEqual([field], contacts.list_contact_fields(company)["fields"])
        transport.body = dict(field)
        self.assertEqual(field, contacts.create_contact_field(company, field))
        transport.body = {"uuid": profile_id, "email": profile["email"]}
        self.assertEqual(profile_id, contacts.upsert_contact_profile(company, profile)["uuid"])
        transport.body = {**transport.body, "values": profile["values"]}
        self.assertEqual(profile["values"], contacts.get_contact_profile(company, profile_id)["values"])

        path = "https://custd.example/api/v1/campaign-email/contacts/agency%20store%2F001"
        self.assertEqual(
            [
                ("GET", path + "/fields", None, "Bearer tenant-admin"),
                ("POST", path + "/fields", field, "Bearer tenant-admin"),
                ("PUT", path, profile, "Bearer tenant-admin"),
                ("GET", path + "/profiles/" + profile_id, None, "Bearer tenant-admin"),
            ],
            [(method, url, payload, headers["Authorization"]) for method, url, payload, headers in transport.calls],
        )


class CampaignContactManagementTest(unittest.TestCase):
    def test_raw_csv_and_opaque_cursor_through_default_http_transport(self) -> None:
        csv = b'email,name\r\nexample@example.test,"Doe, Jane"\r\n'
        calls = []
        root = "/api/v1/campaign-email/contacts/agency%20store%2F001"

        class Handler(http.server.BaseHTTPRequestHandler):
            def log_message(self, format: str, *args: object) -> None:
                pass

            def do_POST(self) -> None:
                content = self.rfile.read(int(self.headers["Content-Length"]))
                calls.append(("POST", self.path, self.headers["Content-Type"], self.headers["Authorization"], content))
                if len(calls) == 1:
                    self.send_response(200)
                    self.end_headers()
                    self.wfile.write(b'{"imported":1,"refusals":[]}')
                    return
                self.send_response(422)
                self.send_header("X-Request-Id", "csv-refused")
                self.end_headers()
                self.wfile.write(b'{"imported":0,"refusals":[{"row":2,"reason":"invalid field"}]}')

            def do_GET(self) -> None:
                calls.append(("GET", self.path, self.headers["Accept"], self.headers["Authorization"], None))
                self.send_response(200)
                self.send_header("x-Custd-Next-Cursor", "next+/=")
                self.end_headers()
                self.wfile.write(csv)

        with http.server.ThreadingHTTPServer(("127.0.0.1", 0), Handler) as server:
            worker = threading.Thread(target=server.serve_forever, daemon=True)
            worker.start()
            try:
                client = CustdClient(base_url=f"http://127.0.0.1:{server.server_port}", token="tenant-admin")
                contacts = client.admin.campaign_email
                self.assertEqual(
                    {"imported": 1, "refusals": []},
                    contacts.import_contacts_csv("agency store/001", csv),
                )
                with self.assertRaises(CampaignContactCSVImportError) as caught:
                    contacts.import_contacts_csv("agency store/001", csv)
                self.assertEqual("csv-refused", caught.exception.request_id)
                self.assertEqual(
                    {"imported": 0, "refusals": [{"row": 2, "reason": "invalid field"}]}, caught.exception.result
                )
                page = contacts.export_contacts_csv("agency store/001", "page+/=")
                self.assertEqual((csv, "next+/="), (page.content, page.next_after))
            finally:
                server.shutdown()
                worker.join()

        self.assertEqual(
            [
                ("POST", root + "/import", "text/csv", "Bearer tenant-admin", csv),
                ("POST", root + "/import", "text/csv", "Bearer tenant-admin", csv),
                ("GET", root + "/export?after=page%2B%2F%3D", "text/csv", "Bearer tenant-admin", None),
            ],
            calls,
        )

    def test_segments_send_the_tenant_path_and_keep_false_and_zero_predicates(self) -> None:
        draft: CampaignAudienceSegmentDraft = {
            "name": "Subscribers",
            "audienceListId": "list",
            "predicates": [{"key": "score", "integer": 0}, {"key": "paid", "boolean": False}],
        }
        segment = {"uuid": "saved", **draft}
        transport = RecordingTransport({"segments": [segment]})
        client = CustdClient(base_url="https://custd.example", token="tenant-admin", admin_transport=transport)
        contacts = client.admin.campaign_email
        self.assertEqual([segment], contacts.list_audience_segments("agency store/001")["segments"])
        transport.body = segment
        self.assertEqual(segment, contacts.create_audience_segment("agency store/001", draft))
        path = "https://custd.example/api/v1/campaign-email/contacts/agency%20store%2F001/segments"
        self.assertEqual(
            [("GET", path, None, "Bearer tenant-admin"), ("POST", path, draft, "Bearer tenant-admin")],
            [(method, url, payload, headers["Authorization"]) for method, url, payload, headers in transport.calls],
        )


class CampaignJourneyTest(unittest.TestCase):
    def test_journeys_use_the_company_routes_and_keep_their_steps(self) -> None:
        draft: CampaignJourneyDraft = {
            "name": "New customers",
            "definition": {
                "entry": {"kind": "signup"},
                "goal": "purchase.made",
                "steps": [
                    {
                        "id": "hello",
                        "kind": "send",
                        "email": {"revision": "rev-a", "values": {}},
                        "emailB": {"revision": "rev-b", "values": {"name": "Sam"}},
                    },
                    {"id": "pause", "kind": "wait", "waitHours": 24},
                    {"id": "check", "kind": "condition", "event": "trial.started", "otherwise": "done"},
                    {"id": "done", "kind": "exit"},
                ],
            },
        }
        journey: dict[str, Any] = {
            **draft,
            "uuid": "journey/1",
            "version": 2,
            "running": False,
            "contacts": {"active": 4, "completed": 3, "goal": 2, "withdrawn": 1, "failed": 0},
            "emails": [{"stepId": "hello", "version": "b", "sent": 5, "goals": 2, "linkQuery": "utm_campaign=hello"}],
        }
        transport = RecordingTransport({"journeys": [journey]})
        client = CustdClient(base_url="https://custd.example", token="tenant-admin", admin_transport=transport)
        journeys = client.admin.campaign_email

        self.assertEqual({"journeys": [journey]}, journeys.list_journeys("agency store/001"))
        transport.body = journey
        self.assertEqual(journey, journeys.create_journey("agency store/001", draft))
        self.assertEqual(journey, journeys.save_journey("agency store/001", "journey/1", draft))
        self.assertEqual(journey, journeys.run_journey("agency store/001", "journey/1", {"running": False}))

        path = "https://custd.example/api/v1/campaign-email/journeys/agency%20store%2F001"
        self.assertEqual(
            [
                ("GET", path, None),
                ("POST", path, draft),
                ("PUT", f"{path}/journey%2F1", draft),
                ("PUT", f"{path}/journey%2F1/running", {"running": False}),
            ],
            [call[:3] for call in transport.calls],
        )

    def test_contact_event_sends_its_id_and_reports_a_repeat(self) -> None:
        event: CampaignContactEvent = {
            "id": "0193dcde-33e0-710a-a507-55fc9a4c142b",
            "email": "sample@example.test",
            "name": "trial.started",
            "occurredAt": "2026-12-08T10:00:00Z",
        }
        transport = RecordingTransport({"recorded": False})
        client = CustdClient(base_url="https://custd.example", token="app-token", admin_transport=transport)

        receipt = client.admin.campaign_email.record_contact_event("acme", event)
        self.assertEqual({"recorded": False}, receipt)
        self.assertEqual(
            [("POST", "https://custd.example/api/v1/campaign-email/contacts/acme/events", event)],
            [call[:3] for call in transport.calls],
        )

    def test_release_7_journey_score_and_action_fields_round_trip(self) -> None:
        draft: CampaignJourneyDraft = {
            "name": "Hot leads",
            "definition": {
                "entry": {"kind": "score", "minScore": 50},
                "steps": [
                    {"id": "gate", "kind": "condition", "minScore": 75, "otherwise": "done"},
                    {"id": "alert", "kind": "notify_slack", "messageTitle": "Hot lead", "messageBody": "Score >= 75"},
                    {"id": "hook", "kind": "notify_webhook", "webhookEvent": "lead.qualified"},
                    {"id": "crm", "kind": "sync_crm", "connectorId": "0193dcde-33e0-710a-a507-55fc9a4c142b"},
                    {"id": "done", "kind": "exit"},
                ],
            },
        }
        journey: dict[str, Any] = {
            **draft,
            "uuid": "journey-r7",
            "version": 1,
            "running": False,
            "contacts": {"active": 0, "completed": 0, "goal": 0, "withdrawn": 0, "failed": 0},
            "emails": [],
        }
        transport = RecordingTransport(journey)
        client = CustdClient(base_url="https://custd.example", token="tenant-admin", admin_transport=transport)

        created = client.admin.campaign_email.create_journey("acme", draft)
        self.assertEqual(50, created["definition"]["entry"]["minScore"])
        self.assertEqual("lead.qualified", created["definition"]["steps"][2]["webhookEvent"])
        self.assertEqual(
            [("POST", "https://custd.example/api/v1/campaign-email/journeys/acme", draft)],
            [call[:3] for call in transport.calls],
        )


class CampaignRelease6And7OperationsTest(unittest.TestCase):
    def test_address_checks_and_inbound_email_operations(self) -> None:
        transport = RecordingTransport({"results": None})
        client = CustdClient(base_url="https://custd.example", token="tenant-admin", admin_transport=transport)
        ce = client.admin.campaign_email
        company = "agency store/001"
        encoded = "agency%20store%2F001"

        check_req: CampaignEmailAddressCheckRequest = {"addresses": ["a@example.test"]}
        self.assertEqual({"results": []}, ce.check_email_addresses(company, check_req))

        domain: dict[str, Any] = {
            "uuid": "dom/1",
            "domain": "reply.example.test",
            "companyDomain": "example.test",
            "proofRecord": {
                "type": "TXT",
                "name": "_custd-challenge.example.test",
                "value": "custd-domain-verification=tok",
            },
            "emitContactEvent": True,
            "deliverWebhook": True,
            "retentionDays": 30,
            "createdAt": "2026-12-11T10:00:00Z",
            "updatedAt": "2026-12-11T10:00:00Z",
        }
        transport.body = {"domains": None}
        self.assertEqual({"domains": []}, ce.list_inbound_email_domains(company))

        create_req: CampaignInboundEmailDomainCreateRequest = {"domain": "reply.example.test", "retentionDays": 30}
        transport.body = domain
        self.assertEqual(domain, ce.create_inbound_email_domain(company, create_req))
        self.assertEqual(domain, ce.verify_inbound_email_domain(company, "dom/1"))

        transport.status = 204
        self.assertIsNone(ce.revoke_inbound_email_domain(company, "dom/1"))

        transport.status = 200
        transport.body = {"deleted": 2}
        erase_req: CampaignInboundEmailEraseRequest = {"email": "a@example.test"}
        self.assertEqual({"deleted": 2}, ce.erase_inbound_email_messages(company, erase_req))

        base = "https://custd.example/api/v1/campaign-email"
        self.assertEqual(
            [
                ("POST", f"{base}/address-checks/{encoded}", check_req),
                ("GET", f"{base}/inbound-domains/{encoded}", None),
                ("POST", f"{base}/inbound-domains/{encoded}", create_req),
                ("POST", f"{base}/inbound-domains/{encoded}/dom%2F1/verify", None),
                ("DELETE", f"{base}/inbound-domains/{encoded}/dom%2F1", None),
                ("POST", f"{base}/inbound-messages/{encoded}/erase", erase_req),
            ],
            [call[:3] for call in transport.calls],
        )

    def test_tracking_and_message_archive_operations(self) -> None:
        settings: dict[str, Any] = {
            "trackingEnabled": True,
            "openTrackingEnabled": True,
            "clickTrackingEnabled": False,
            "brandedBaseUrl": "https://track.example.test",
            "archiveEnabled": True,
            "archiveRetentionDays": 30,
            "operatorArchiveAllowed": True,
        }
        transport = RecordingTransport(settings)
        client = CustdClient(base_url="https://custd.example", token="tenant-admin", admin_transport=transport)
        ce = client.admin.campaign_email

        self.assertEqual(settings, ce.get_tracking_settings("acme"))
        update_req: CampaignTrackingSettingsRequest = {
            "trackingEnabled": True,
            "openTrackingEnabled": True,
            "clickTrackingEnabled": False,
            "brandedBaseUrl": "https://track.example.test",
            "archiveEnabled": True,
            "archiveRetentionDays": 30,
        }
        self.assertEqual(settings, ce.update_tracking_settings("acme", update_req))

        metrics: dict[str, Any] = {
            "counts": {"humanOpens": 3, "automatedOpens": 1, "humanClicks": 2, "automatedClicks": 0}
        }
        transport.body = metrics
        self.assertEqual(
            metrics,
            ce.get_tracking_metrics("acme", delivery_uuid="del-1", run_id="run-1", journey_id="j1"),
        )

        transport.body = {"items": None}
        self.assertEqual(
            {"items": []},
            ce.list_message_archives("acme", recipient="a@example.test", delivery_uuid="del-1"),
        )

        detail: dict[str, Any] = {
            "deliveryUuid": "del/1",
            "messageUuid": "msg-1",
            "templateId": "campaign",
            "recipientEmail": "a@example.test",
            "fromAddress": "news@example.test",
            "subject": "Hello",
            "compressedBytes": 128,
            "sentAt": "2026-12-11T10:00:00Z",
            "expiresAt": "2027-01-10T10:00:00Z",
            "html": "<p>Hello</p>",
            "text": "Hello",
        }
        transport.body = detail
        self.assertEqual(detail, ce.get_message_archive("acme", "del/1"))

        erase_req: CampaignMessageArchiveEraseRequest = {"recipientEmail": "a@example.test"}
        transport.body = {"erasedCount": 1}
        self.assertEqual({"erasedCount": 1}, ce.erase_message_archives("acme", erase_req))

        base = "https://custd.example/api/v1/campaign-email"
        self.assertEqual(
            [
                ("GET", f"{base}/tracking-settings/acme", None),
                ("PUT", f"{base}/tracking-settings/acme", update_req),
                ("GET", f"{base}/tracking-metrics/acme?deliveryUuid=del-1&runId=run-1&journeyId=j1", None),
                ("GET", f"{base}/archives/acme?recipient=a%40example.test&deliveryUuid=del-1", None),
                ("GET", f"{base}/archives/acme/del%2F1", None),
                ("POST", f"{base}/archives/acme/erase", erase_req),
            ],
            [call[:3] for call in transport.calls],
        )

    def test_lead_scoring_and_crm_connector_operations(self) -> None:
        transport = RecordingTransport({"rules": None})
        client = CustdClient(base_url="https://custd.example", token="tenant-admin", admin_transport=transport)
        ce = client.admin.campaign_email

        self.assertEqual({"rules": []}, ce.list_lead_score_rules("acme"))

        rule_req: CampaignLeadScoreRuleRequest = {
            "name": "Trial started",
            "triggerKind": "event",
            "eventName": "trial.started",
            "points": 25,
        }
        rule: dict[str, Any] = {
            **rule_req,
            "uuid": "rule/1",
            "enabled": True,
            "createdAt": "2026-12-11T10:00:00Z",
            "updatedAt": "2026-12-11T10:00:00Z",
        }
        transport.body = rule
        self.assertEqual(rule, ce.create_lead_score_rule("acme", rule_req))
        self.assertEqual(rule, ce.update_lead_score_rule("acme", "rule/1", rule_req))

        transport.status = 204
        self.assertIsNone(ce.delete_lead_score_rule("acme", "rule/1"))

        transport.status = 200
        transport.body = {"scores": None}
        self.assertEqual({"scores": []}, ce.list_lead_scores("acme", email="a@example.test", limit=10))

        transport.body = {"connectors": None}
        self.assertEqual({"connectors": []}, ce.list_crm_connectors("acme"))

        conn_req: CampaignCRMConnectorRequest = {
            "name": "HubSpot",
            "endpointUrl": "https://crm.example.test/sync",
            "fieldMapping": {"email": "email", "lead_score": "score"},
        }
        conn: dict[str, Any] = {
            "uuid": "conn/1",
            "name": "HubSpot",
            "endpointUrl": "https://crm.example.test/sync",
            "authHeaderName": "Authorization",
            "hasCredential": True,
            "fieldMapping": {"email": "email", "lead_score": "score"},
            "enabled": True,
            "createdAt": "2026-12-11T10:00:00Z",
            "updatedAt": "2026-12-11T10:00:00Z",
        }
        transport.body = conn
        self.assertEqual(conn, ce.create_crm_connector("acme", conn_req))
        self.assertEqual(conn, ce.update_crm_connector("acme", "conn/1", conn_req))
        self.assertEqual(conn, ce.revoke_crm_connector("acme", "conn/1"))

        sync_req: CampaignCRMSyncRequest = {"email": "a@example.test", "idempotencyKey": "sync-1"}
        delivery: dict[str, Any] = {
            "uuid": "deliv-1",
            "connectorId": "conn/1",
            "idempotencyKey": "sync-1",
            "email": "a@example.test",
            "payloadHash": "abc",
            "state": "pending",
            "attemptCount": 0,
            "createdAt": "2026-12-11T10:00:00Z",
            "updatedAt": "2026-12-11T10:00:00Z",
        }
        transport.body = delivery
        self.assertEqual(delivery, ce.queue_crm_sync("acme", "conn/1", sync_req))

        transport.body = {"deliveries": None}
        self.assertEqual({"deliveries": []}, ce.list_crm_sync_deliveries("acme", "conn/1", limit=5))

        base = "https://custd.example/api/v1/campaign-email"
        self.assertEqual(
            [
                ("GET", f"{base}/lead-scoring/rules/acme", None),
                ("POST", f"{base}/lead-scoring/rules/acme", rule_req),
                ("PUT", f"{base}/lead-scoring/rules/acme/rule%2F1", rule_req),
                ("DELETE", f"{base}/lead-scoring/rules/acme/rule%2F1", None),
                ("GET", f"{base}/lead-scoring/scores/acme?email=a%40example.test&limit=10", None),
                ("GET", f"{base}/crm-connectors/acme", None),
                ("POST", f"{base}/crm-connectors/acme", conn_req),
                ("PUT", f"{base}/crm-connectors/acme/conn%2F1", conn_req),
                ("POST", f"{base}/crm-connectors/acme/conn%2F1/revoke", None),
                ("POST", f"{base}/crm-connectors/acme/conn%2F1/sync", sync_req),
                ("GET", f"{base}/crm-connectors/acme/conn%2F1/deliveries?limit=5", None),
            ],
            [call[:3] for call in transport.calls],
        )

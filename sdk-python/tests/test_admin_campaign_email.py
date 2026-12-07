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
    CampaignJourneyDraft,
    CampaignSignupForm,
    CampaignSignupFormRequest,
    CustdClient,
)


class RecordingTransport:
    def __init__(self, body: dict[str, Any]) -> None:
        self.body = body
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
        return {"status": 200, "body": json.dumps(self.body)}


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
                self.assertEqual({"imported": 0, "refusals": [{"row": 2, "reason": "invalid field"}]},
                                 caught.exception.result)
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

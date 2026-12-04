"""Campaign email SDK calls recorded from the typed API contract."""

import json
import sys
import unittest
from pathlib import Path
from typing import Any

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

from custd import (
    CampaignAudienceList,
    CampaignAudienceListCreateRequest,
    CampaignAudienceListResponse,
    CampaignContactField,
    CampaignContactProfileUpdate,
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

"""Campaign email SDK calls recorded from the typed API contract."""

import json
import sys
import unittest
from pathlib import Path
from typing import Any

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

from custd import CampaignSignupForm, CampaignSignupFormRequest, CustdClient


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

from __future__ import annotations

import json
import pathlib
import sys
import unittest
from typing import Any

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1] / "src"))

from custd import AppSMSProviderView, CustdClient

FIXTURE = json.loads(
    (pathlib.Path(__file__).resolve().parents[2] / "contract-fixtures" / "app-notifications.json").read_text(
        encoding="utf-8"
    )
)


class AppNotificationsTests(unittest.TestCase):
    def test_all_routes_hit_server_root_and_redact_callback_token(self) -> None:
        recorded: list[tuple[str, str, Any]] = []
        provider_with_token = {**FIXTURE["smsProviderView"], "callbackToken": "super-secret-callback"}
        responses: list[tuple[int, dict[str, Any]]] = [
            (201, FIXTURE["template"]),
            (200, FIXTURE["listTemplatesResponse"]),
            (200, FIXTURE["template"]),
            (200, FIXTURE["template"]),
            (200, FIXTURE["previewResponse"]),
            (200, FIXTURE["previewResponse"]),
            (200, provider_with_token),
            (200, provider_with_token),
            (202, FIXTURE["sendResult"]),
            (200, FIXTURE["cancelResult"]),
            (200, FIXTURE["deliveryStatus"]),
        ]

        def transport(
            method: str,
            url: str,
            body: Any,
            headers: dict[str, str],
            timeout: float,
        ) -> dict[str, Any]:
            del headers, timeout
            recorded.append((method, url, body))
            status, payload = responses.pop(0)
            return {"status": status, "body": json.dumps(payload)}

        # Even when base_url includes /api/v1, notifications must hit /v1/app-notifications/* on server root.
        client = CustdClient(
            base_url="https://custd.example/api/v1",
            token="app-tok",
            admin_transport=transport,
        )

        client.app_notifications.create_app_notification_template("meridian", FIXTURE["createTemplateRequest"])
        client.app_notifications.list_app_notification_templates("meridian")
        client.app_notifications.get_app_notification_template("meridian", "appointment_reminder", version=1)
        client.app_notifications.get_app_notification_template_version("meridian", "appointment_reminder", 1)
        client.app_notifications.preview_app_notification_template("meridian", FIXTURE["previewRequest"])
        client.app_notifications.preview_app_notification_template_by_key(
            "meridian", "appointment_reminder", {"variables": {"title": "Checkup"}}
        )
        provider = client.app_notifications.get_app_sms_provider("meridian")
        updated = client.app_notifications.upsert_app_sms_provider("meridian", FIXTURE["upsertSMSProviderRequest"])
        client.app_notifications.send_app_notification("meridian", FIXTURE["sendRequest"])
        client.app_notifications.cancel_app_notification("meridian", FIXTURE["cancelRequest"])
        client.app_notifications.get_app_notification_status("meridian", "appt-123-24h")

        self.assertIsInstance(provider, AppSMSProviderView)
        self.assertEqual(provider.callbackToken, "super-secret-callback")
        self.assertNotIn("super-secret-callback", repr(provider))
        self.assertIn("[REDACTED]", repr(provider))
        self.assertNotIn("super-secret-callback", repr(updated))

        self.assertEqual(
            [(m, u) for m, u, _ in recorded],
            [
                ("POST", "https://custd.example/v1/app-notifications/meridian/templates"),
                ("GET", "https://custd.example/v1/app-notifications/meridian/templates"),
                ("GET", "https://custd.example/v1/app-notifications/meridian/templates/appointment_reminder?version=1"),
                ("GET", "https://custd.example/v1/app-notifications/meridian/templates/appointment_reminder/versions/1"),
                ("POST", "https://custd.example/v1/app-notifications/meridian/preview"),
                ("POST", "https://custd.example/v1/app-notifications/meridian/templates/appointment_reminder/preview"),
                ("GET", "https://custd.example/v1/app-notifications/meridian/sms-provider"),
                ("PUT", "https://custd.example/v1/app-notifications/meridian/sms-provider"),
                ("POST", "https://custd.example/v1/app-notifications/meridian/send"),
                ("POST", "https://custd.example/v1/app-notifications/meridian/cancel"),
                ("GET", "https://custd.example/v1/app-notifications/meridian/deliveries/appt-123-24h"),
            ],
        )


if __name__ == "__main__":
    unittest.main()

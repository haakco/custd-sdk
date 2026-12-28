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

        # Even when base_url includes /api/v1, notifications must hit /v1/notifications/environments/* on server root.
        client = CustdClient(
            base_url="https://custd.example/api/v1",
            token="app-tok",
            admin_transport=transport,
        )

        client.app_notifications.create_app_notification_template("env-1", FIXTURE["createTemplateRequest"])
        client.app_notifications.list_app_notification_templates("env-1")
        client.app_notifications.get_app_notification_template("env-1", "appointment_reminder", version=1)
        client.app_notifications.get_app_notification_template_version("env-1", "appointment_reminder", 1)
        client.app_notifications.preview_app_notification_template("env-1", FIXTURE["previewRequest"])
        client.app_notifications.preview_app_notification_template_by_key(
            "env-1", "appointment_reminder", {"variables": {"title": "Checkup"}}
        )
        provider = client.app_notifications.get_app_sms_provider("env-1")
        updated = client.app_notifications.upsert_app_sms_provider("env-1", FIXTURE["upsertSMSProviderRequest"])
        client.app_notifications.send_app_notification("env-1", FIXTURE["sendRequest"])
        client.app_notifications.cancel_app_notification("env-1", FIXTURE["cancelRequest"])
        client.app_notifications.get_app_notification_status("env-1", "appt-123-24h")

        self.assertIsInstance(provider, AppSMSProviderView)
        self.assertEqual(provider.callbackToken, "super-secret-callback")
        self.assertNotIn("super-secret-callback", repr(provider))
        self.assertIn("[REDACTED]", repr(provider))
        self.assertNotIn("super-secret-callback", repr(updated))

        self.assertEqual(
            [(m, u) for m, u, _ in recorded],
            [
                ("POST", "https://custd.example/v1/notifications/environments/env-1/templates"),
                ("GET", "https://custd.example/v1/notifications/environments/env-1/templates"),
                (
                    "GET",
                    "https://custd.example/v1/notifications/environments/env-1/templates/appointment_reminder?version=1",
                ),
                (
                    "GET",
                    "https://custd.example/v1/notifications/environments/env-1/templates/appointment_reminder/versions/1",
                ),
                ("POST", "https://custd.example/v1/notifications/environments/env-1/preview"),
                (
                    "POST",
                    "https://custd.example/v1/notifications/environments/env-1/templates/appointment_reminder/preview",
                ),
                ("GET", "https://custd.example/v1/notifications/environments/env-1/sms-provider"),
                ("PUT", "https://custd.example/v1/notifications/environments/env-1/sms-provider"),
                ("POST", "https://custd.example/v1/notifications/environments/env-1/send"),
                ("POST", "https://custd.example/v1/notifications/environments/env-1/cancel"),
                ("GET", "https://custd.example/v1/notifications/environments/env-1/deliveries/appt-123-24h"),
            ],
        )

    def test_signing_secret_response_redacts_primary_and_previous_secrets(self) -> None:
        payload = {
            "signingSecret": "jobsec_primary_super_secret",
            "previousSigningSecret": "jobsec_previous_super_secret",
            "previousSigningSecretExpiresAt": "2026-12-29T10:00:00Z",
        }

        def transport(
            method: str,
            url: str,
            body: Any,
            headers: dict[str, str],
            timeout: float,
        ) -> dict[str, Any]:
            del method, url, body, headers, timeout
            return {"status": 200, "body": json.dumps(payload)}

        client = CustdClient(
            base_url="https://custd.example",
            token="app-tok",
            admin_transport=transport,
        )

        fetched = client.app_notifications.get_durable_job_signing_secret("env-1")
        self.assertEqual(fetched["signingSecret"], payload["signingSecret"])
        self.assertEqual(fetched["previousSigningSecret"], payload["previousSigningSecret"])
        self.assertEqual(fetched["previousSigningSecretExpiresAt"], payload["previousSigningSecretExpiresAt"])
        rendered = repr(fetched)
        self.assertNotIn(payload["signingSecret"], rendered)
        self.assertNotIn(payload["previousSigningSecret"], rendered)
        self.assertEqual(rendered.count("[REDACTED]"), 2)


if __name__ == "__main__":
    unittest.main()

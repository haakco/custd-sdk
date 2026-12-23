import pathlib
import sys
import unittest
from typing import Any

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1] / "src"))

from custd import CustdClient


class NotificationWebhookAdminTest(unittest.TestCase):
    def setUp(self) -> None:
        self.payloads: list[Any] = []

        def transport(method: str, url: str, payload: Any, headers: Any, timeout: Any) -> dict[str, Any]:
            self.payloads.append(payload)
            return {"status": 200, "body": "{}"}

        client = CustdClient(base_url="http://localhost:8080", token="t", admin_transport=transport)
        self.webhooks = client.admin.webhooks

    def test_create_sends_the_app_environment_and_event_types(self) -> None:
        self.webhooks.create(
            {
                "companySlug": "acme",
                "name": "Orders",
                "endpoint": "https://hooks.example.test",
                "enabled": True,
                "appSlug": "shop",
                "environmentId": "env-1",
                "eventTypes": ["order.created"],
            }
        )

        sent = self.payloads[0]
        self.assertEqual(
            ("shop", "env-1", ["order.created"]), (sent["appSlug"], sent["environmentId"], sent["eventTypes"])
        )

    def test_replay_sends_the_reason_the_server_requires(self) -> None:
        self.webhooks.replay_delivery("d1", {"reason": "Receiver fixed"})

        self.assertEqual([{"reason": "Receiver fixed"}], self.payloads)


if __name__ == "__main__":
    unittest.main()

from __future__ import annotations

import json
import pathlib
import sys
import unittest
from typing import Any

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1] / "src"))

from custd import (
    APP_REALTIME_STATE_IDLE,
    APP_REALTIME_STATE_LIVE,
    CustdClient,
)

FIXTURE = json.loads(
    (pathlib.Path(__file__).resolve().parents[2] / "contract-fixtures" / "app-realtime.json").read_text(
        encoding="utf-8"
    )
)


class AppRealtimeTests(unittest.TestCase):
    def test_app_realtime_routes_follow_wire_contract(self) -> None:
        recorded: list[tuple[str, str, Any, dict[str, str]]] = []
        responses: list[tuple[int, dict[str, Any]]] = [
            (202, FIXTURE["publishResult"]),
            (200, FIXTURE["grant"]),
            (200, FIXTURE["statusLive"]),
            (200, FIXTURE["statusIdle"]),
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
            status, payload = responses.pop(0)
            return {"status": status, "body": json.dumps(payload)}

        client = CustdClient(
            base_url="http://localhost:8080",
            token="app-server-token",
            admin_transport=transport,
        )

        published = client.admin.auth_projects.publish_app_realtime_changes("done when", FIXTURE["publishRequest"])
        self.assertEqual(published["accepted"], 1)

        grant = client.admin.auth_projects.create_app_realtime_grant("done-when", FIXTURE["grantRequest"])
        self.assertEqual(grant["token"], FIXTURE["grant"]["token"])
        self.assertEqual(grant["expiresAt"], "2026-12-15T18:00:00Z")

        live = client.admin.auth_projects.get_app_realtime_status("done-when")
        self.assertEqual(live["state"], APP_REALTIME_STATE_LIVE)
        self.assertEqual(live.get("lastPublishedAt"), "2026-12-15T17:55:00Z")
        self.assertEqual(live["accepted"], {"lastHour": 120, "last24Hours": 940})
        self.assertEqual(live["rateLimited"]["last24Hours"], 2)
        self.assertEqual(live["connections"], 14)
        self.assertEqual(live["subscriptions"], 28)
        self.assertEqual(live["limits"]["maxChannelSubscriptions"], 1000)

        idle = client.admin.auth_projects.get_app_realtime_status("done-when")
        self.assertEqual(idle["state"], APP_REALTIME_STATE_IDLE)
        self.assertNotIn("lastPublishedAt", idle)

        self.assertEqual(
            [(m, u, b) for m, u, b, _ in recorded],
            [
                (
                    "POST",
                    "http://localhost:8080/api/v1/realtime/environments/done%20when/changes",
                    FIXTURE["publishRequest"],
                ),
                (
                    "POST",
                    "http://localhost:8080/api/v1/realtime/environments/done-when/grants",
                    FIXTURE["grantRequest"],
                ),
                ("GET", "http://localhost:8080/api/v1/realtime/environments/done-when/status", None),
                ("GET", "http://localhost:8080/api/v1/realtime/environments/done-when/status", None),
            ],
        )


if __name__ == "__main__":
    unittest.main()

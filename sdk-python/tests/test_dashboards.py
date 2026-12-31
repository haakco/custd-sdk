"""Unit tests for DashboardsClient, public share header auth, and Stage 4 telemetry fields."""

import json
import unittest
from typing import Any

from custd import CustdClient, read_shared_dashboard
from custd.transport import TransportResult


class DashboardsAndTelemetryTests(unittest.TestCase):
    def test_shared_dashboard_header_and_stage4_telemetry_contracts(self) -> None:
        recorded: list[tuple[str, str, dict[str, str], Any]] = []
        answers: list[dict[str, Any]] = [
            {
                "dashboard": {
                    "panels": [],
                    "uuid": "dash-1",
                    "slug": "ops",
                    "title": "Ops",
                    "description": "",
                    "folder": "",
                    "tags": [],
                    "visibility": "company",
                    "isBuiltin": False,
                    "defaultRange": "6h",
                    "refreshSeconds": 30,
                    "variables": [],
                    "version": 1,
                    "createdAt": "2026-12-31T00:00:00Z",
                    "updatedAt": "2026-12-31T00:00:00Z",
                },
                "policy": {"lockedVariables": {"service": "api"}, "allowRangeChange": False},
            },
            {
                "defaultDays": 30,
                "effectiveLogsDays": 90,
                "effectiveTracesDays": 90,
                "enforcementEnabled": True,
                "legalHold": False,
                "activeAllowances": [],
                "upgradeOffers": [],
            },
            {
                "data": {
                    "metric": "http.server.duration",
                    "kind": "gauge",
                    "aggregate": "p95",
                    "start": "2026-12-31T00:00:00Z",
                    "end": "2026-12-31T01:00:00Z",
                    "stepSeconds": 60,
                    "omittedLines": 0,
                    "lastObservedAt": "2026-12-31T00:59:00Z",
                    "lines": [],
                },
                "count": 0,
                "hasMore": False,
                "source": "postgres_raw",
            },
            {"data": [], "count": 0, "hasMore": False, "source": "postgres_raw"},
            {
                "routes": [
                    {
                        "serviceName": "api",
                        "route": "/api/v1/dashboards",
                        "telemetryCoverage": "full",
                        "requestCount": 42,
                        "serverErrors": 0,
                        "slowRequests": 1,
                    }
                ]
            },
        ]

        def transport(
            method: str, url: str, body: Any, headers: dict[str, str], _timeout: float
        ) -> TransportResult:
            idx = len(recorded)
            recorded.append((method, url, dict(headers), body))
            return TransportResult(
                status=200,
                body=json.dumps(answers[idx]).encode("utf-8"),
                headers={"Content-Type": "application/json"},
            )

        shared = read_shared_dashboard("http://localhost:8080", "dsh_public_tok", transport=transport)
        self.assertEqual(shared["dashboard"]["slug"], "ops")
        self.assertEqual(recorded[0][2].get("X-Dashboard-Share-Token"), "dsh_public_tok")
        self.assertNotIn("Authorization", recorded[0][2])

        client = CustdClient(base_url="http://localhost:8080", token="secret-bearer", admin_transport=transport)
        retention = client.admin.retention.get_telemetry_retention("acme")
        self.assertEqual(retention["effectiveLogsDays"], 90)
        self.assertEqual(recorded[1][1], "http://localhost:8080/api/v1/companies/acme/telemetry/retention")

        metric = client.analytics.query_telemetry_metric(
            {
                "metric": "http.server.duration",
                "aggregate": "p95",
                "filters": [{"label": "http.route", "prefixes": ["/api/"]}],
            }
        )
        self.assertEqual(metric["data"].get("lastObservedAt"), "2026-12-31T00:59:00Z")
        metric_sent = recorded[2][3]
        self.assertEqual(metric_sent["aggregate"], "p95")
        self.assertEqual(metric_sent["filters"][0]["prefixes"], ["/api/"])

        client.analytics.search_telemetry_logs(
            {
                "environment": "production",
                "attributes": {"tenant": "acme"},
                "attributeIn": {"http.method": ["GET", "POST"]},
                "attributePrefixes": {"http.route": "/api/"},
            }
        )
        log_sent = recorded[3][3]
        self.assertEqual(log_sent["environment"], "production")
        self.assertEqual(log_sent["attributes"], {"tenant": "acme"})
        self.assertEqual(log_sent["attributeIn"], {"http.method": ["GET", "POST"]})
        self.assertEqual(log_sent["attributePrefixes"], {"http.route": "/api/"})

        health = client.analytics.get_telemetry_runtime_health({"routes": [{"route": "/api/v1/dashboards"}]})
        self.assertEqual(health["routes"][0].get("requestCount"), 42)


if __name__ == "__main__":
    unittest.main()

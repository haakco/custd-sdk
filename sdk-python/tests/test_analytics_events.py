import json
import unittest
from datetime import timedelta
from typing import Any

from custd import OAUTH_PURPOSE_TELEMETRY, CustdClient, OAuthClientCreateRequest, TelemetryRuntimeHealthLookup
from custd._checks import MAX_ANALYTICS_LABEL_FILTERS


class FakeTransport:
    def __init__(self, body: dict[str, Any], status: int = 200):
        self.body = body
        self.status = status
        self.calls: list[tuple[str, str, dict[str, Any] | None, dict[str, str], float]] = []

    def __call__(
        self,
        method: str,
        url: str,
        body: dict[str, Any] | None,
        headers: dict[str, str],
        timeout: float,
    ) -> dict[str, Any]:
        self.calls.append((method, url, body, headers, timeout))
        return {"status": self.status, "body": json.dumps(self.body)}


RESPONSE: dict[str, Any] = {
    "results": [{"eventTypeSlug": "page_view", "payload": {"path": "/"}}],
    "count": 1,
    "sources": [
        {
            "name": "postgres",
            "count": 1,
            "complete": True,
            "fresh": True,
            "queryDurationMs": 4,
            "freshnessLagMs": 12,
        }
    ],
    "timing": {
        "eventLagP50Ms": 10,
        "eventLagP95Ms": 20,
        "eventLagMaxMs": 30,
        "queryDurationMs": 4,
        "snapshotAgeMs": 100,
    },
}


RANGE_RESPONSE: dict[str, Any] = {
    "rows": [{"eventTypeSlug": "page_view", "payload": {"path": "/"}}],
    "count": 3,
    "buckets": [
        {
            "date": "2026-09-14",
            "count": 1,
            "source": "duckdb",
            "complete": True,
            "queryDurationMs": 4,
            "parquetUriCount": 2,
        },
        {"date": "2026-09-15", "count": 2, "source": "duckdb", "complete": True, "queryDurationMs": 5},
    ],
    "sources": [
        {"name": "duckdb", "count": 3, "complete": True, "fresh": False, "queryDurationMs": 9, "freshnessLagMs": 0}
    ],
    "timing": {
        "eventLagP50Ms": 10,
        "eventLagP95Ms": 20,
        "eventLagMaxMs": 30,
        "queryDurationMs": 9,
        "snapshotAgeMs": 100,
    },
}


class AnalyticsEventRangeClientTest(unittest.TestCase):
    def test_queries_the_range_route_and_surfaces_per_day_buckets(self) -> None:
        transport = FakeTransport(RANGE_RESPONSE)
        client = CustdClient(base_url="http://localhost:8080", token="token", admin_transport=transport)

        response = client.analytics.query_range(
            {
                "from": "2026-09-14",
                "to": "2026-09-15",
                "eventType": "page_view",
                "limit": 10000,
                "source": "auto",
                "groupBy": "day",
            }
        )

        self.assertEqual(["POST"], [call[0] for call in transport.calls])
        self.assertEqual(["http://localhost:8080/api/v1/analytics/query-range"], [call[1] for call in transport.calls])
        self.assertEqual(
            {
                "from": "2026-09-14",
                "to": "2026-09-15",
                "eventType": "page_view",
                "limit": 10000,
                "source": "auto",
                "groupBy": "day",
            },
            transport.calls[0][2],
        )
        # The per-day completeness belongs to the server; it is surfaced unchanged.
        self.assertEqual(2, len(response["buckets"]))
        self.assertTrue(response["buckets"][0]["complete"])
        self.assertEqual(2, response["buckets"][0]["parquetUriCount"])
        self.assertEqual(3, response["count"])
        self.assertEqual(9, response["timing"]["queryDurationMs"])

    def test_serialises_only_documented_public_fields(self) -> None:
        transport = FakeTransport(RANGE_RESPONSE)
        client = CustdClient(base_url="http://localhost:8080", token="token", admin_transport=transport)

        client.analytics.query_range(
            {"from": "2026-09-14", "to": "2026-09-15", "anonymousId": "subject-1", "countOnly": True}
        )

        self.assertEqual({"from": "2026-09-14", "to": "2026-09-15"}, transport.calls[0][2])

    def test_rejects_a_malformed_range_success_body(self) -> None:
        malformed: list[Any] = [
            "",  # empty body
            {},
            {key: value for key, value in RANGE_RESPONSE.items() if key != "rows"},
            {**RANGE_RESPONSE, "rows": {"unexpected": RANGE_RESPONSE["rows"]}},
            {**RANGE_RESPONSE, "sources": {"unexpected": RANGE_RESPONSE["sources"]}},
            {key: value for key, value in RANGE_RESPONSE.items() if key != "timing"},
            {
                **RANGE_RESPONSE,
                "timing": {key: value for key, value in RANGE_RESPONSE["timing"].items() if key != "snapshotAgeMs"},
            },
            {
                **RANGE_RESPONSE,
                "buckets": [{key: value for key, value in RANGE_RESPONSE["buckets"][0].items() if key != "complete"}],
            },
            {
                **RANGE_RESPONSE,
                "sources": [{key: value for key, value in RANGE_RESPONSE["sources"][0].items() if key != "fresh"}],
            },
            {**RANGE_RESPONSE, "count": "3"},
            # A present optional field must satisfy its declared type; only an absent
            # one may be omitted.
            {**RANGE_RESPONSE, "timing": {**RANGE_RESPONSE["timing"], "oldestEventTimestamp": []}},
            {
                **RANGE_RESPONSE,
                "buckets": [{**RANGE_RESPONSE["buckets"][0], "parquetUriCount": {}}],
            },
            # A row declares `payload` as an object, so a present null or list must not
            # pass as one.
            {**RANGE_RESPONSE, "rows": [{"eventTypeSlug": "page_view", "payload": None}]},
            {**RANGE_RESPONSE, "rows": [{"eventTypeSlug": "page_view", "payload": []}]},
        ]

        for payload in malformed:
            with self.subTest(payload=payload):
                transport = FakeTransport(payload)
                client = CustdClient(base_url="http://localhost:8080", token="token", admin_transport=transport)
                with self.assertRaises(ValueError):
                    client.analytics.query_range({"from": "2026-09-14", "to": "2026-09-15"})
                self.assertEqual(1, len(transport.calls))

    def test_rejects_retired_sources_before_sending(self) -> None:
        for source in ("postgres", "rollup", "materialized"):
            with self.subTest(source=source):
                transport = FakeTransport(RANGE_RESPONSE)
                client = CustdClient(base_url="http://localhost:8080", token="token", admin_transport=transport)
                with self.assertRaises(ValueError):
                    client.analytics.query_range({"from": "2026-09-14", "to": "2026-09-15", "source": source})
                self.assertEqual([], transport.calls)

    def test_rejects_invalid_ranges_before_sending(self) -> None:
        too_many = [{"key": "k", "value": "v"} for _ in range(MAX_ANALYTICS_LABEL_FILTERS + 1)]
        cases: list[dict[str, Any]] = [
            {},
            {"from": "14-09-2026", "to": "2026-09-15"},
            {"from": "2026-02-30", "to": "2026-03-01"},
            {"from": "20260914", "to": "2026-09-15"},
            {"from": "2026-09-15", "to": "2026-09-14"},
            {"from": "2026-01-01", "to": "2026-05-02"},
            {"from": "2026-09-14", "to": "2026-09-15", "groupBy": "week"},
            {"from": "2026-09-14", "to": "2026-09-15", "labelFilters": too_many},
            {"from": "2026-09-14", "to": "2026-09-15", "source": "not-a-source"},
        ]

        for case in cases:
            with self.subTest(case=case):
                transport = FakeTransport(RANGE_RESPONSE)
                client = CustdClient(base_url="http://localhost:8080", token="token", admin_transport=transport)
                with self.assertRaises(ValueError):
                    client.analytics.query_range(case)
                self.assertEqual([], transport.calls)

    def test_accepts_an_empty_source_as_the_default(self) -> None:
        transport = FakeTransport(RANGE_RESPONSE)
        client = CustdClient(base_url="http://localhost:8080", token="token", admin_transport=transport)

        client.analytics.query_range({"from": "2026-09-14", "to": "2026-09-15", "source": ""})

        # An empty source is normalized to an omitted one, matching the Go SDK's
        # omitempty wire tag.
        self.assertEqual({"from": "2026-09-14", "to": "2026-09-15"}, transport.calls[0][2])

    def test_accepts_a_range_at_exactly_the_day_cap(self) -> None:
        transport = FakeTransport(RANGE_RESPONSE)
        client = CustdClient(base_url="http://localhost:8080", token="token", admin_transport=transport)

        # 2026-01-01..2026-04-30 is 120 inclusive days, the documented maximum.
        client.analytics.query_range({"from": "2026-01-01", "to": "2026-04-30"})
        self.assertEqual(1, len(transport.calls))


class AnalyticsEventClientTest(unittest.TestCase):
    def test_queries_the_tenant_route_and_surfaces_the_server_assessment(self) -> None:
        transport = FakeTransport(RESPONSE)
        client = CustdClient(base_url="http://localhost:8080", token="token", admin_transport=transport)

        response = client.analytics.query({"date": "2026-09-14", "eventType": "page_view", "limit": 50})

        # The tenant route, not the admin one: the credential already names the tenant.
        self.assertEqual(["POST"], [call[0] for call in transport.calls])
        self.assertEqual(["http://localhost:8080/api/v1/analytics/query"], [call[1] for call in transport.calls])
        # The server's own completeness and freshness assessment is surfaced verbatim.
        self.assertTrue(response["sources"][0]["complete"])
        self.assertTrue(response["sources"][0]["fresh"])
        self.assertEqual(20, response["timing"]["eventLagP95Ms"])
        self.assertEqual([{"eventTypeSlug": "page_view", "payload": {"path": "/"}}], response["results"])

    def test_serialises_only_documented_public_fields(self) -> None:
        transport = FakeTransport(RESPONSE)
        client = CustdClient(base_url="http://localhost:8080", token="token", admin_transport=transport)

        # anonymousId is an internal exact-subject predicate and countOnly is an internal
        # flag. Both are absent from the service's public JSON contract, so a caller must
        # not be able to smuggle them onto the wire by passing extra properties.
        client.analytics.query({"date": "2026-09-14", "anonymousId": "subject-1", "countOnly": True})

        self.assertEqual({"date": "2026-09-14"}, transport.calls[0][2])

    def test_rejects_answer_only_sources_before_sending(self) -> None:
        for source in ("postgres", "rollup", "materialized"):
            with self.subTest(source=source):
                transport = FakeTransport(RESPONSE)
                client = CustdClient(base_url="http://localhost:8080", token="token", admin_transport=transport)
                with self.assertRaises(ValueError):
                    client.analytics.query({"date": "2026-09-14", "source": source})
                self.assertEqual([], transport.calls)

    def test_rejects_invalid_requests_before_sending(self) -> None:
        too_many = [{"key": "k", "value": "v"} for _ in range(MAX_ANALYTICS_LABEL_FILTERS + 1)]
        cases: list[dict[str, Any]] = [
            {},
            {"date": "2026-09-14", "labelFilters": too_many},
            {"date": "2026-09-14", "source": "not-a-source"},
        ]

        for case in cases:
            with self.subTest(case=case):
                transport = FakeTransport(RESPONSE)
                client = CustdClient(base_url="http://localhost:8080", token="token", admin_transport=transport)
                with self.assertRaises(ValueError):
                    client.analytics.query(case)
                self.assertEqual([], transport.calls)


class AnalyticsLogDimensionFilterTest(unittest.TestCase):
    def test_query_serialises_the_four_promoted_filters(self) -> None:
        transport = FakeTransport(RESPONSE)
        client = CustdClient(base_url="http://localhost:8080", token="token", admin_transport=transport)

        client.analytics.query(
            {
                "date": "2026-09-14",
                "severity": "error",
                "service": "checkout-api",
                "subClient": "acme-store",
                "resource": "srv-1",
            }
        )

        body = transport.calls[0][2]
        assert body is not None
        self.assertEqual(body["severity"], "error")
        self.assertEqual(body["service"], "checkout-api")
        self.assertEqual(body["subClient"], "acme-store")
        self.assertEqual(body["resource"], "srv-1")

    def test_query_omits_an_empty_filter(self) -> None:
        transport = FakeTransport(RESPONSE)
        client = CustdClient(base_url="http://localhost:8080", token="token", admin_transport=transport)

        client.analytics.query({"date": "2026-09-14", "severity": ""})

        self.assertEqual(transport.calls[0][2], {"date": "2026-09-14"})

    def test_range_query_serialises_the_promoted_filters(self) -> None:
        transport = FakeTransport(RANGE_RESPONSE)
        client = CustdClient(base_url="http://localhost:8080", token="token", admin_transport=transport)

        client.analytics.query_range(
            {"from": "2026-09-14", "to": "2026-09-15", "severity": "error", "subClient": "acme-store"}
        )

        body = transport.calls[0][2]
        assert body is not None
        self.assertEqual(body["severity"], "error")
        self.assertEqual(body["subClient"], "acme-store")
        self.assertNotIn("service", body)

    def test_telemetry_reads_send_only_the_named_query_parameters(self) -> None:
        transport = FakeTransport({"data": None, "count": 0, "hasMore": False, "source": "parquet"})
        client = CustdClient(base_url="http://localhost:8080", token="token", admin_transport=transport)

        client.analytics.get_telemetry_dependencies()
        page = client.analytics.get_telemetry_dependencies(from_time="2026-11-01T00:00:00Z")

        base = "http://localhost:8080/api/v1/telemetry/"
        self.assertEqual([], page["data"])
        self.assertEqual(
            [
                base + "dependencies",
                base + "dependencies?from=2026-11-01T00%3A00%3A00Z",
            ],
            [call[1] for call in transport.calls],
        )

    def test_runtime_health_looks_up_many_routes_at_once(self) -> None:
        known = {"serviceName": "api", "telemetryCoverage": "slow_only", "serverErrors": 0, "slowRequests": 3}
        transport = FakeTransport({"routes": [{**known, "route": "/cases"}, {**known, "route": "/new"}]})
        client = CustdClient(base_url="http://localhost:8080", token="token", admin_transport=transport)

        lookup: TelemetryRuntimeHealthLookup = {
            "routes": [{"method": "GET", "route": "/cases"}, {"route": "/new"}],
            "windowHours": 48,
        }
        health = client.analytics.get_telemetry_runtime_health(lookup)

        self.assertEqual("http://localhost:8080/api/v1/telemetry/health/lookup", transport.calls[0][1])
        self.assertEqual(lookup, transport.calls[0][2])
        self.assertEqual(["/cases", "/new"], [route["route"] for route in health["routes"]])
        self.assertNotIn("errorRate", health["routes"][0])

    def test_an_incident_lists_route_health_and_the_code_of_a_span(self) -> None:
        health = {"serviceName": "api", "route": "/cases", "telemetryCoverage": "instrumented", "serverErrors": 2}
        span = {"spanId": "s-1", "codePath": "src/cases.py", "codeFunction": "Case.close", "codeLine": 12}
        transport = FakeTransport({"anchor": "trace", "health": [health], "trace": {"spans": [span]}})
        client = CustdClient(base_url="http://localhost:8080", token="token", admin_transport=transport)

        incident = client.analytics.get_telemetry_incident_context({"traceId": "t-1"})

        self.assertEqual([2], [route["serverErrors"] for route in incident["health"]])
        self.assertEqual("src/cases.py", incident["trace"]["spans"][0]["codePath"])
        self.assertEqual(12, incident["trace"]["spans"][0]["codeLine"])

    def test_a_trace_search_can_name_one_site(self) -> None:
        transport = FakeTransport({"data": [], "count": 0, "hasMore": False, "source": "postgres_raw"})
        client = CustdClient(base_url="http://localhost:8080", token="token", admin_transport=transport)

        client.analytics.search_telemetry_traces({"siteUuid": "site-1"})

        self.assertEqual({"siteUuid": "site-1"}, transport.calls[0][2])

    def test_a_telemetry_credential_names_its_site(self) -> None:
        transport = FakeTransport({})
        client = CustdClient(base_url="http://localhost:8080", token="token", admin_transport=transport)

        request: OAuthClientCreateRequest = {
            "clientId": "shop-telemetry",
            "companySlug": "acme",
            "purposeProfile": OAUTH_PURPOSE_TELEMETRY,
            "siteUuid": "site-1",
        }
        client.admin.oauth_clients.create(request, {"idempotency_key": "key-0001"})

        self.assertEqual({**request, "purposeProfile": "telemetry"}, transport.calls[0][2])

    def test_a_metric_query_sends_its_filters_as_given(self) -> None:
        transport = FakeTransport({"data": {"metric": "m", "lines": []}, "count": 0, "hasMore": False, "source": "x"})
        client = CustdClient(base_url="http://localhost:8080", token="token", admin_transport=transport)

        client.analytics.query_telemetry_metric(
            {"metric": "m", "filters": [{"label": "host.name", "value": "web-1"}], "groupBy": ["state"]}
        )

        self.assertEqual(
            {"metric": "m", "filters": [{"label": "host.name", "value": "web-1"}], "groupBy": ["state"]},
            transport.calls[0][2],
        )

    def test_an_own_systems_missing_peak_is_apart_from_zero(self) -> None:
        transport = FakeTransport({"peaks": {"cpuCores": 0}, "usage": {"parts": None, "events": None}})
        client = CustdClient(base_url="http://localhost:8080", token="token", admin_transport=transport)

        usage = client.analytics.get_telemetry_system_usage("s1", range="7d")

        self.assertEqual({"cpuCores": 0}, usage["peaks"])
        self.assertEqual([], usage["usage"]["parts"])

    def test_telemetry_log_context_sends_its_window_in_nanoseconds(self) -> None:
        transport = FakeTransport({"data": [], "count": 0, "hasMore": False, "source": "parquet"})
        client = CustdClient(base_url="http://localhost:8080", token="token", admin_transport=transport)

        client.analytics.get_telemetry_log_context(
            {
                "serviceName": "api",
                "traceId": "",
                "anchor": "2026-11-01T00:00:00Z",
                "window": timedelta(seconds=90),
                "limit": 10,
            }
        )

        body = transport.calls[0][2]
        assert body is not None
        self.assertEqual(
            {
                "serviceName": "api",
                "traceId": "",
                "anchor": "2026-11-01T00:00:00Z",
                "window": 90_000_000_000,
                "limit": 10,
            },
            body,
        )


if __name__ == "__main__":
    unittest.main()

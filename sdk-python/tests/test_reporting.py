import json
import unittest
from pathlib import Path
from typing import Any

from custd import CustdClient, RequestError

FIXTURES = Path(__file__).resolve().parents[2] / "contract-fixtures"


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


def fixture(name: str) -> dict[str, Any]:
    return json.loads((FIXTURES / name).read_text())


class ReportingClientTest(unittest.TestCase):
    def test_unavailable_preserves_canonical_problem(self) -> None:
        transport = FakeTransport(fixture("reporting-unavailable-problem.json"), status=503)
        client = CustdClient(base_url="http://localhost:8080", token="token", admin_transport=transport)

        with self.assertRaises(RequestError) as raised:
            client.reporting.dashboard("executive")

        error = raised.exception
        self.assertTrue(error.unavailable)
        self.assertEqual(503, error.status)
        self.assertEqual("reporting_unavailable", error.code)
        self.assertEqual("bounded", error.retryability)
        self.assertEqual("retry", error.next_action["action"])

    def test_transport_failure_is_typed_unavailable(self) -> None:
        def unavailable_transport(*_args: object) -> dict[str, Any]:
            raise OSError("connection refused")

        client = CustdClient(base_url="http://localhost:8080", token="token", admin_transport=unavailable_transport)
        with self.assertRaises(RequestError) as raised:
            client.reporting.dashboard("executive")
        self.assertTrue(raised.exception.unavailable)
        self.assertEqual("transport_unavailable", raised.exception.code)

    def test_report_export_lifecycle_uses_authenticated_routes(self) -> None:
        export_id = "123e4567-e89b-42d3-a456-426614174000"
        transport = FakeTransport({"id": export_id, "state": "queued"})
        client = CustdClient(base_url="http://localhost:8080", token="token", admin_transport=transport)
        client.reporting.create_export({"dashboardKey": "executive", "formats": ["csv"], "parameters": {}})
        client.reporting.get_export(export_id)
        client.reporting.cancel_export(export_id, "done")
        self.assertEqual(
            ["/reporting/exports", f"/reporting/exports/{export_id}", f"/reporting/exports/{export_id}/cancel"],
            [call[1].removeprefix("http://localhost:8080/api/v1") for call in transport.calls],
        )

    def test_output_selects_canonical_ready_output(self) -> None:
        output_uuid = "33333333-3333-4333-8333-333333333333"
        response = {"outputUuid": output_uuid, "processingState": "ready"}
        transport = FakeTransport(response)
        client = CustdClient(base_url="http://localhost:8080", token="token", admin_transport=transport)
        self.assertEqual(response, client.reporting.output(output_uuid))
        self.assertEqual(f"http://localhost:8080/api/v1/reporting/outputs/{output_uuid}", transport.calls[0][1])

    def test_outputs_decode_null_lists_as_empty(self) -> None:
        output = "33333333-3333-4333-8333-333333333333"
        for outputs, expected in (
            (None, []),
            ([{"outputUuid": output, "warnings": None}], [{"outputUuid": output, "warnings": []}]),
        ):
            transport = FakeTransport({"outputs": outputs})
            client = CustdClient(base_url="http://localhost:8080", token="token", admin_transport=transport)
            self.assertEqual({"outputs": expected}, client.reporting.outputs())

    def test_subject_insight_sends_closed_request_and_returns_rendered_data(self) -> None:
        response = fixture("reporting-subject-insight-response.json")
        for fixture_name in (
            "reporting-subject-insight-request.json",
            "reporting-subject-insight-date-range-request.json",
        ):
            with self.subTest(fixture=fixture_name):
                transport = FakeTransport(response)
                client = CustdClient(base_url="http://localhost:8080", token="token", admin_transport=transport)
                request = fixture(fixture_name)

                result = client.reporting.subject_insight(request)

                self.assertEqual(response["data"], result["data"])
                self.assertEqual("POST", transport.calls[0][0])
                self.assertEqual("http://localhost:8080/api/v1/reporting/insights/subject", transport.calls[0][1])
                self.assertEqual(request, transport.calls[0][2])

    def test_subject_insight_keeps_optional_delivery_route(self) -> None:
        response = fixture("reporting-subject-insight-response.json")
        receipt = {"recipientId": "recipient", "outcome": "remote_accepted", "occurredAt": "2026-06-01T00:00:00Z"}
        response["data"]["emailDelivery"] = {
            "complete": True,
            "recipients": [receipt, {**receipt, "deliveryRoute": "mailbox"}],
        }
        client = CustdClient(
            base_url="http://localhost:8080", token="token", admin_transport=FakeTransport(response)
        )
        result = client.reporting.subject_insight(fixture("reporting-subject-insight-request.json"))
        recipients = result["data"]["emailDelivery"]["recipients"]
        self.assertNotIn("deliveryRoute", recipients[0])
        self.assertEqual("mailbox", recipients[1]["deliveryRoute"])

    def test_subject_insight_rejects_missing_subject_and_unknown_fields(self) -> None:
        transport = FakeTransport({})
        client = CustdClient(base_url="http://localhost:8080", token="token", admin_transport=transport)

        for request in (
            fixture("invalid-reporting-subject-insight-missing-subject.json"),
            {"template": "subject_activity", "subject": "subject_7f3b", "filters": []},
            {"template": "subject_activity", "subject": "subject_7f3b", "from": "2026-07-01T00:00:00Z"},
            {
                "template": "subject_activity",
                "subject": "subject_7f3b",
                "from": "2026-07-01T00:00:00Z",
                "to": "2026-07-18T00:00:00Z",
                "rangeDays": 18,
            },
            {"template": "Invalid", "subject": "subject_7f3b", "rangeDays": 7},
            {
                "template": "subject_activity",
                "subject": "subject_7f3b",
                "from": "2026-07-18T00:00:00Z",
                "to": "2026-07-01T00:00:00Z",
            },
            {"template": "subject_activity", "subject": "subject_7f3b", "rangeDays": True},
            {
                "template": "subject_activity",
                "subject": "subject_7f3b",
                "from": "2026-02-30T00:00:00Z",
                "to": "2026-03-01T00:00:00Z",
            },
            {
                "template": "subject_activity",
                "subject": "subject_7f3b",
                "from": "2026-02-01T00:00Z",
                "to": "2026-03-01T00:00:00Z",
            },
        ):
            with self.subTest(request=request), self.assertRaises(ValueError):
                client.reporting.subject_insight(request)

        self.assertEqual([], transport.calls)

    def test_subject_insight_rejects_malformed_rendered_widget(self) -> None:
        invalid_type = fixture("reporting-subject-insight-response.json")
        invalid_type["data"]["queryDurationMs"] = True
        invalid_optional = fixture("reporting-subject-insight-response.json")
        invalid_optional["data"]["metadata"] = {"resolvedTemplate": "learning_subject"}
        for response in (fixture("invalid-reporting-subject-insight-response.json"), invalid_type, invalid_optional):
            with self.subTest(response=response):
                transport = FakeTransport(response)
                client = CustdClient(base_url="http://localhost:8080", token="token", admin_transport=transport)

                with self.assertRaisesRegex(ValueError, "rendered widget"):
                    client.reporting.subject_insight(
                        {"template": "subject_activity", "subject": "subject_7f3b", "rangeDays": 7}
                    )

    def test_subject_insight_rejects_unsafe_trust_diagnostics(self) -> None:
        response = fixture("reporting-subject-insight-response.json")
        response["data"]["trust"] = {"token": "secret"}
        transport = FakeTransport(response)
        client = CustdClient(base_url="http://localhost:8080", token="token", admin_transport=transport)

        with self.assertRaisesRegex(ValueError, "unsafe reporting trust diagnostics"):
            client.reporting.subject_insight(fixture("reporting-subject-insight-request.json"))

    def test_subject_insight_propagates_reporting_auth_error(self) -> None:
        transport = FakeTransport({}, status=403)
        client = CustdClient(base_url="http://localhost:8080", token="token", admin_transport=transport)

        with self.assertRaisesRegex(RequestError, "status 403"):
            client.reporting.subject_insight(fixture("reporting-subject-insight-request.json"))

    def test_reporting_dashboard_reads_generic_pack_dashboard(self) -> None:
        transport = FakeTransport(fixture("reporting-dashboard-security.json"))
        client = CustdClient(base_url="http://localhost:8080", token="token", admin_transport=transport)

        dashboard = client.reporting.dashboard("security_operations")

        self.assertEqual("security_operations", dashboard["key"])
        self.assertEqual("14d", dashboard["defaultRange"])
        self.assertEqual(300, dashboard["refreshSeconds"])
        self.assertEqual(["reporting:read"], dashboard["requiredScopes"])
        self.assertEqual("security_events", dashboard["widgets"][0]["template"])
        self.assertEqual(["event_count"], dashboard["widgets"][0]["metrics"])
        self.assertEqual(["severity"], dashboard["widgets"][0]["dimensions"])
        self.assertEqual("GET", transport.calls[0][0])
        self.assertEqual(
            "http://localhost:8080/api/v1/reporting/dashboards/security_operations",
            transport.calls[0][1],
        )

    def test_reporting_query_returns_trust_diagnostics(self) -> None:
        transport = FakeTransport(fixture("reporting-query-rendered.json"))
        client = CustdClient(base_url="http://localhost:8080", token="token", admin_transport=transport)

        request = fixture("reporting-query-security.json")
        widget = client.reporting.query(request)

        self.assertEqual(50, widget["value"]["value"])
        self.assertEqual(50, widget["value"]["sampleCount"])
        self.assertTrue(widget["value"]["complete"])
        self.assertFalse(widget["value"]["truncated"])
        self.assertEqual(42, widget["queryDurationMs"])
        self.assertEqual(1, widget["parquetUriCount"])
        self.assertEqual(120000, widget["snapshotAgeMs"])
        self.assertEqual(8000, widget["eventLagP95Ms"])
        self.assertEqual(25, widget["delta"]["value"])
        self.assertEqual(100, widget["deltaPercent"])
        self.assertEqual("vs previous period", widget["deltaLabel"])
        self.assertEqual("auto", widget["buckets"][0]["source"])
        self.assertTrue(widget["buckets"][0]["value"]["complete"])
        self.assertEqual(42, widget["buckets"][0]["queryDurationMs"])
        self.assertEqual(1, widget["buckets"][0]["parquetUriCount"])
        self.assertEqual("healthy", widget["trust"]["status"])
        self.assertEqual("complete", widget["trust"]["rollupState"])
        self.assertEqual("none", widget["trust"]["retryability"])
        self.assertEqual("none", widget["trust"]["nextAction"]["action"])
        self.assertEqual("security-event/1.0.0", widget["trust"]["schemaVersion"])
        self.assertEqual("complete", widget["trust"]["coverage"])
        self.assertEqual("reporting.read", widget["trust"]["permissionClass"])
        self.assertEqual([], widget["trust"]["queryWarnings"])
        self.assertEqual("POST", transport.calls[0][0])
        self.assertEqual("http://localhost:8080/api/v1/reporting/query", transport.calls[0][1])
        request_body = transport.calls[0][2]
        self.assertEqual(request, request_body)

    def test_query_output_sends_the_callers_query_document_verbatim(self) -> None:
        output_uuid = "33333333-3333-4333-8333-333333333333"
        transport = FakeTransport({"data": fixture("reporting-query-rendered.json")})
        client = CustdClient(base_url="http://localhost:8080", token="token", admin_transport=transport)
        document = {**fixture("reporting-query-security.json"), "futureOption": {"kept": True}}

        client.reporting.query_output(output_uuid, document)

        self.assertEqual(f"http://localhost:8080/api/v1/reporting/outputs/{output_uuid}/query", transport.calls[0][1])
        self.assertEqual(document, transport.calls[0][2])

    def test_reporting_query_serializes_max_rows_without_row_limit(self) -> None:
        transport = FakeTransport(fixture("reporting-query-rendered.json"))
        client = CustdClient(base_url="http://localhost:8080", token="token", admin_transport=transport)
        request = fixture("reporting-query-max-rows.json")

        client.reporting.query(request)

        request_body = transport.calls[0][2]
        self.assertEqual(request, request_body)
        self.assertEqual(50, request_body["maxRows"] if request_body else None)
        self.assertNotIn("rowLimit", request_body or {})

    def test_reporting_query_rejects_unsafe_trust_diagnostics(self) -> None:
        transport = FakeTransport(fixture("reporting-query-unsafe-trust.json"))
        client = CustdClient(base_url="http://localhost:8080", token="token", admin_transport=transport)

        with self.assertRaises(ValueError) as raised:
            client.reporting.query(
                {
                    "template": "awthy_secure_checkout_flow",
                    "metrics": ["flow_completion_rate"],
                    "rangeDays": 1,
                }
            )

        message = str(raised.exception)
        self.assertEqual("custd: unsafe reporting trust diagnostics", message)
        for unsafe_value in (
            "customer@example.test",
            "unknown",
            "failed",
            "none",
            "not_enough_data",
            "enabled",
            "present",
        ):
            self.assertNotIn(unsafe_value, message)

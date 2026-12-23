import asyncio
import json
import unittest
from pathlib import Path
from typing import Any

from custd import (
    HTTP_ENDPOINT_TIMING_EVENT_TYPE_SLUG,
    HTTP_ENDPOINT_TIMING_MAX_ROUTE_LENGTH,
    HTTP_ENDPOINT_TIMING_SCHEMA_VERSION,
    CustdClient,
    EndpointTimingASGIMiddleware,
    EndpointTimingWSGIMiddleware,
    ValidationError,
    create_http_endpoint_timing_event,
    sanitize_endpoint_timing_route,
    status_class_from_code,
)

FIXTURE = json.loads(
    (Path(__file__).resolve().parents[2] / "contract-fixtures" / "http-endpoint-timing.json").read_text(
        encoding="utf-8"
    )
)


class HttpEndpointTimingTest(unittest.TestCase):
    def test_contract_fixture(self) -> None:
        for key in ("valid", "minimal"):
            case = FIXTURE[key]
            event = create_http_endpoint_timing_event(case["input"])
            self.assertEqual(HTTP_ENDPOINT_TIMING_EVENT_TYPE_SLUG, event["eventTypeSlug"])
            self.assertEqual(HTTP_ENDPOINT_TIMING_SCHEMA_VERSION, event["schemaVersion"])
            self.assertEqual({"device": {"type": "server"}}, event["context"])
            self.assertEqual(case["expectedPayload"], event["payload"])
            self.assertEqual("companySlug" in case["input"], "companySlug" in event)

        for row in FIXTURE["routeNormalization"]:
            self.assertEqual(row["expected"], sanitize_endpoint_timing_route(row["raw"]))

        self.assertEqual(
            HTTP_ENDPOINT_TIMING_MAX_ROUTE_LENGTH,
            len(sanitize_endpoint_timing_route("/" + ("a" * 300))),
        )

        for row in FIXTURE["statusClasses"]:
            self.assertEqual(row["expected"], status_class_from_code(row["statusCode"]))

        for rejected in FIXTURE["rejected"]:
            with self.subTest(case=rejected["name"]):
                with self.assertRaises(ValidationError):
                    create_http_endpoint_timing_event(rejected["input"])

    def test_wsgi_and_asgi_middlewares_record_bounded_routes_and_fail_open(self) -> None:
        sent: list[dict[str, Any]] = []

        def transport(url: str, event: Any, headers: dict[str, str], timeout: float) -> dict[str, Any]:
            sent.append({"url": url, "event": event})
            return {"status": 202, "body": {"success": True}}

        client = CustdClient(
            base_url="http://localhost:8080",
            token="test-token",
            environment="production",
            queue={"enabled": False},
            transport=transport,
        )

        def wsgi_app(environ: dict[str, Any], start_response: Any) -> list[bytes]:
            start_response("201 Created", [("Content-Type", "text/plain")])
            return [b"ok"]

        wsgi = EndpointTimingWSGIMiddleware(
            wsgi_app,
            client=client,
            company_slug="acme",
            service="orders-api",
            get_db_metrics=lambda _env: {"dbQueries": 3, "dbDurationMs": 20, "slowestQueryMs": 12},
        )
        list(
            wsgi(
                {"REQUEST_METHOD": "post", "CUSTD_ROUTE_TEMPLATE": "/api/v1/orders/{id}?secret=1", "PATH_INFO": "/raw"},
                lambda _status, _headers, _exc=None: None,
            )
        )
        # Missing route template fails open without emitting.
        list(wsgi({"REQUEST_METHOD": "GET", "PATH_INFO": "/raw/123?token=abc"}, lambda _s, _h, _e=None: None))

        class FakeRoute:
            path = "/api/v1/items/{item_id}"

        async def asgi_app(scope: dict[str, Any], receive: Any, send: Any) -> None:
            await send({"type": "http.response.start", "status": 404, "headers": []})
            await send({"type": "http.response.body", "body": b"missing"})

        asgi = EndpointTimingASGIMiddleware(
            asgi_app,
            client=client,
            company_slug="acme",
            service="items-api",
        )

        async def run_asgi() -> None:
            async def noop_receive() -> dict[str, Any]:
                return {"type": "http.request"}

            async def noop_send(_msg: dict[str, Any]) -> None:
                return None

            await asgi({"type": "http", "method": "GET", "route": FakeRoute()}, noop_receive, noop_send)

        asyncio.run(run_asgi())

        self.assertEqual(2, len(sent))
        self.assertEqual("production", sent[0]["event"]["labels"]["custd.environment"])
        self.assertEqual("/api/v1/orders/{id}", sent[0]["event"]["payload"]["route"])
        self.assertEqual("2xx", sent[0]["event"]["payload"]["statusClass"])
        self.assertEqual(3, sent[0]["event"]["payload"]["dbQueries"])
        self.assertEqual("/api/v1/items/{item_id}", sent[1]["event"]["payload"]["route"])
        self.assertEqual("4xx", sent[1]["event"]["payload"]["statusClass"])

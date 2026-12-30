"""How WSGI and ASGI requests become traces, with stand-ins for what each framework leaves for a middleware."""

from __future__ import annotations

import asyncio
import inspect
import pathlib
import re
import sys
import types
import unittest
from collections.abc import Callable, Iterable, Iterator
from typing import Any
from unittest import mock

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1] / "src"))

from custd import (
    DjangoTraceRouteMiddleware,
    TraceASGIMiddleware,
    Tracer,
    TraceWSGIMiddleware,
    current_trace_ids,
    record_trace_query,
    set_trace_route,
)
from custd.tracing_middleware import _plain_django_route
from test_tracing import FakeRuntime, attributes

PARENT = "00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01"


def names(roots: list[dict[str, Any]]) -> list[str]:
    return [root["name"] for root in roots]


class WSGITest(unittest.TestCase):
    def setUp(self) -> None:
        self.runtime = FakeRuntime()
        self.tracer = self.runtime.tracer()

    def request(self, app: Callable[..., Iterable[bytes]], path: str = "/orders/42", **environ: Any) -> list[bytes]:
        """Call the application as a server does, and take the whole answer."""
        self.started: list[Any] = []
        body = TraceWSGIMiddleware(app, self.tracer)(
            {"REQUEST_METHOD": "GET", "PATH_INFO": path, **environ}, lambda *arguments: self.started.append(arguments)
        )
        try:
            return list(body)
        finally:
            if hasattr(body, "close"):
                body.close()

    def test_a_request_is_sent_with_its_queries(self) -> None:
        rule = types.SimpleNamespace(url_rule=types.SimpleNamespace(rule="/orders/<int:order>"))

        def app(environ: dict[str, Any], start_response: Callable[..., Any]) -> list[bytes]:
            environ["werkzeug.request"] = rule
            start_response("200 OK", [("A", "b")])
            record_trace_query("sqlite", "select 1", 1)
            environ["werkzeug.request"] = None  # as Flask does when the call returns
            return [b"hello"]

        self.assertEqual([b"hello"], self.request(app, HTTP_TRACEPARENT=PARENT, QUERY_STRING="email=secret"))
        self.assertEqual([("200 OK", [("A", "b")])], self.started)
        (root,) = self.runtime.roots(self.tracer)
        self.assertEqual("GET /orders/<int:order>", root["name"])
        self.assertEqual("00f067aa0ba902b7", root["parentSpanId"])
        self.assertEqual("1", attributes(root)["db.query.count"])
        self.assertNotIn(b"secret", self.runtime.bodies[0])
        self.assertNotIn(b"42", self.runtime.bodies[0].replace(root["spanId"].encode(), b""))

    def test_a_route_that_nothing_names_is_unmatched_and_never_the_address(self) -> None:
        def app(_: dict[str, Any], start_response: Callable[..., Any]) -> list[bytes]:
            start_response("404 Not Found", [])
            return []

        self.request(app)
        self.assertEqual(["GET unmatched"], names(self.runtime.roots(self.tracer)))

    def test_an_answer_that_is_made_while_it_is_sent_is_a_part_of_the_request(self) -> None:
        closed = []

        class Body:
            def __iter__(self) -> Iterator[bytes]:
                for _ in range(3):
                    record_trace_query("sqlite", "select 1", 1)
                    yield b"part"

            def close(self) -> None:
                record_trace_query("sqlite", "select 1", 1)
                closed.append(current_trace_ids())

        def app(_: dict[str, Any], start_response: Callable[..., Any]) -> Body:
            start_response("200 OK", [])
            set_trace_route("report/{name}")
            return Body()

        environ = {"REQUEST_METHOD": "GET", "PATH_INFO": "/report/x"}
        body: Any = TraceWSGIMiddleware(app, self.tracer)(environ, lambda *_: None)
        parts = iter(body)
        self.assertEqual(b"part", next(parts))
        self.assertIsNone(current_trace_ids(), "nothing stays behind in the server's thread")
        self.assertEqual([b"part", b"part"], list(parts))
        self.assertEqual([], self.runtime.roots(self.tracer))
        body.close()
        (root,) = self.runtime.roots(self.tracer)
        self.assertEqual("GET /report/{name}", root["name"])
        self.assertEqual("4", attributes(root)["db.query.count"])
        self.assertIsNotNone(closed[0])

    def test_an_exception_reaches_the_server_and_is_a_failure(self) -> None:
        def raises(_: dict[str, Any], start_response: Callable[..., Any]) -> list[bytes]:
            raise KeyError("secret")

        def raises_later(_: dict[str, Any], start_response: Callable[..., Any]) -> Iterator[bytes]:
            start_response("200 OK", [])
            yield b"part"
            raise KeyError("secret")

        self.runtime.random = 0.5
        for app in (raises, raises_later):
            with self.subTest(app.__name__), self.assertRaises(KeyError):
                self.request(app)
        roots = self.runtime.roots(self.tracer)
        self.assertEqual(2, len(roots))
        for root in roots:
            self.assertEqual({"code": 2}, root["status"])
            self.assertEqual(("KeyError", "500"), (attributes(root)["error.type"], self._status(root)))

    def test_health_checks_and_a_tracer_that_is_off_leave_the_application_alone(self) -> None:
        def app(_: dict[str, Any], start_response: Callable[..., Any]) -> list[bytes]:
            start_response("200 OK", [])
            self.assertIsNone(current_trace_ids())
            return [b"ok"]

        self.assertEqual([b"ok"], self.request(app, "/healthz"))
        self.assertEqual([], self.runtime.roots(self.tracer))
        self.tracer = Tracer(None)
        self.assertEqual([b"ok"], self.request(app))

    def test_a_server_can_still_send_a_file_itself(self) -> None:
        class FileWrapper(list[bytes]):
            pass

        body = FileWrapper([b"file"])

        def app(_: dict[str, Any], start_response: Callable[..., Any]) -> FileWrapper:
            start_response("200 OK", [])
            return body

        environ = {"REQUEST_METHOD": "GET", "PATH_INFO": "/file", "wsgi.file_wrapper": FileWrapper}
        self.assertIs(body, TraceWSGIMiddleware(app, self.tracer)(environ, lambda *_: None))
        self.assertEqual(1, len(self.runtime.roots(self.tracer)))

    @staticmethod
    def _status(root: dict[str, Any]) -> str:
        return attributes(root)["http.response.status_code"]


class ASGITest(unittest.TestCase):
    def setUp(self) -> None:
        self.runtime = FakeRuntime()
        self.tracer = self.runtime.tracer()

    def request(self, app: Callable[..., Any], path: str = "/orders/42", **scope: Any) -> list[dict[str, Any]]:
        return asyncio.run(self.answer(app, path, **scope))

    async def answer(self, app: Callable[..., Any], path: str = "/orders/42", **scope: Any) -> list[dict[str, Any]]:
        sent = []

        async def receive() -> dict[str, Any]:
            return {"type": "http.request"}

        async def send(message: dict[str, Any]) -> None:
            sent.append(message)

        base = {"type": "http", "method": "GET", "path": path, "headers": [], "root_path": ""}
        await TraceASGIMiddleware(app, self.tracer)({**base, **scope}, receive, send)
        return sent

    @staticmethod
    def app(template: str | None = None, *, status: int = 200, params: dict[str, Any] | None = None) -> Any:
        async def app(scope: dict[str, Any], receive: Any, send: Any) -> None:
            if template is not None:
                pattern = re.compile("^" + re.sub(r"{\w+}", "[^/]+", template) + "$")
                scope["route"] = types.SimpleNamespace(path=template, path_regex=pattern)
                scope["path_params"] = params or {}
            await send({"type": "http.response.start", "status": status})
            await send({"type": "http.response.body", "body": b"a", "more_body": True})
            await send({"type": "http.response.body", "body": b"b"})

        return app

    def test_a_request_is_named_after_its_route(self) -> None:
        headers = [(b"traceparent", PARENT.encode())]
        self.assertEqual(3, len(self.request(self.app("/orders/{order}"), headers=headers)))
        (root,) = self.runtime.roots(self.tracer)
        self.assertEqual("GET /orders/{order}", root["name"])
        self.assertEqual("4bf92f3577b34da6a3ce929d0e0e4736", root["traceId"])

    def test_the_prefix_of_an_included_router_is_a_part_of_the_route(self) -> None:
        for template, path, params, expected in (
            ("/{order}", "/api/v1/orders/42", {"order": 42}, "/api/v1/orders/{order}"),
            ("/{order}", "/acme/orders/42", {"order": 42, "tenant": "acme"}, "/{tenant}/orders/{order}"),
            ("", "/api/orders", {}, "/api/orders"),
            # A value that is not found as it was written could be left in the prefix.
            ("/{order}", "/007/orders/42", {"order": 42, "tenant": 7}, "/{order}"),
            ("/{order}", "/va/orders/42", {"order": 42, "version": "a"}, "/{order}"),
            (None, "/secret", {}, "unmatched"),
        ):
            with self.subTest(path=path, params=params):
                self.runtime.bodies.clear()
                self.request(self.app(template, params=params), path)
                self.assertEqual([f"GET {expected}"], names(self.runtime.roots(self.tracer)))

    def test_the_path_of_a_mounted_application_is_not_sent(self) -> None:
        app = self.app("/orders/{id}", params={"id": 42})

        async def mounted(scope: dict[str, Any], receive: Any, send: Any) -> None:
            scope["root_path"] = "/secret"
            await app(scope, receive, send)

        self.request(mounted, "/secret/orders/42")
        self.assertEqual(["GET /orders/{id}"], names(self.runtime.roots(self.tracer)))

    def test_background_work_after_the_answer_is_not_a_part_of_the_request(self) -> None:
        async def app(scope: dict[str, Any], receive: Any, send: Any) -> None:
            await self.app("/")(scope, receive, send)
            self.assertIsNone(current_trace_ids())
            self.runtime.now_ns += 60_000_000_000
            raise RuntimeError("in the background")

        self.runtime.random = 0.5
        with self.assertRaises(RuntimeError):
            self.request(app)
        self.assertEqual([], self.runtime.roots(self.tracer))

    def test_an_exception_after_its_error_page_gives_its_class(self) -> None:
        async def app(scope: dict[str, Any], receive: Any, send: Any) -> None:
            await self.app("/", status=500)(scope, receive, send)
            raise KeyError("secret")

        self.runtime.random = 0.5
        with self.assertRaises(KeyError):
            self.request(app)
        (root,) = self.runtime.roots(self.tracer)
        self.assertEqual("KeyError", attributes(root)["error.type"])

    def test_requests_that_run_at_the_same_time_do_not_mix(self) -> None:
        def app(count: int) -> Any:
            async def queries(scope: dict[str, Any], receive: Any, send: Any) -> None:
                for _ in range(count):
                    await asyncio.sleep(0)
                    # A thread pool gets a copy of the context, as it does in FastAPI.
                    await asyncio.to_thread(record_trace_query, "sqlite", "select 1", 1)
                await self.app(f"/{count}")(scope, receive, send)

            return queries

        async def all_at_once() -> None:
            await asyncio.gather(*(self.answer(app(count), f"/{count}") for count in range(1, 6)))

        asyncio.run(all_at_once())
        roots = self.runtime.roots(self.tracer)
        self.assertEqual(5, len(roots))
        for root in roots:
            self.assertEqual(f"GET /{attributes(root)['db.query.count']}", root["name"])

    def test_a_scope_that_reads_unlike_the_known_frameworks_harms_nothing(self) -> None:
        app = self.app("/{a}", params={"b": 1})

        async def odd(scope: dict[str, Any], receive: Any, send: Any) -> None:
            scope["path"] = None
            await app(scope, receive, send)

        self.assertEqual(3, len(self.request(odd)))
        self.assertEqual(["GET unmatched"], names(self.runtime.roots(self.tracer)))

    def test_a_cancelled_request_without_an_answer_is_not_a_failure(self) -> None:
        async def app(scope: dict[str, Any], receive: Any, send: Any) -> None:
            raise asyncio.CancelledError

        with self.assertRaises(asyncio.CancelledError):
            self.request(app)
        self.assertEqual([], self.runtime.roots(self.tracer))

    def test_health_checks_and_other_protocols_are_not_traced(self) -> None:
        self.request(self.app("/"), "/healthz")
        self.request(self.app("/"), "/service/health", root_path="/service")
        self.request(self.app("/"), type="websocket")
        self.assertEqual([], self.runtime.roots(self.tracer))


class DjangoTest(unittest.TestCase):
    REQUEST = types.SimpleNamespace(resolver_match=types.SimpleNamespace(route="api/^users/(?P<pk>[^/.]+)/$"))

    def setUp(self) -> None:
        self.runtime = FakeRuntime()
        self.tracer = self.runtime.tracer()

    def test_a_route_reads_as_a_path(self) -> None:
        for route, expected in (
            ("users/<int:pk>/", "users/<int:pk>/"),
            ("", ""),
            (r"^users/(?P<pk>[^/.]+)/$", "users/{pk}/"),
            ("api/users/$", "api/users/"),
            (r"^users/(?P<pk>[^/.]+)\.(?P<format>[a-z0-9]+)/?$", "users/{pk}.{format}/"),
            (r"^(?P<day>(\d{2}|[()]x)-\))/([0-9]+)\Z", "{day}/{}"),
        ):
            with self.subTest(route):
                self.assertEqual(expected, _plain_django_route(route))

    def test_the_route_and_the_exception_are_known(self) -> None:
        def view(_: Any) -> str:
            middleware.process_exception(self.REQUEST, KeyError("secret"))
            return "answer"

        middleware = DjangoTraceRouteMiddleware(view)

        def app(_: dict[str, Any], start_response: Callable[..., Any]) -> list[bytes]:
            self.assertEqual("answer", middleware(self.REQUEST))
            start_response("500 Internal Server Error", [])
            return []

        TraceWSGIMiddleware(app, self.tracer)({"REQUEST_METHOD": "GET", "PATH_INFO": "/"}, lambda *_: None)
        (root,) = self.runtime.roots(self.tracer)
        self.assertEqual("GET /api/users/{pk}/", root["name"])
        self.assertEqual("KeyError", attributes(root)["error.type"])

    def test_an_asynchronous_view_is_awaited(self) -> None:
        async def view(_: Any) -> str:
            return "answer"

        marked: list[Any] = []
        asgiref = types.SimpleNamespace(markcoroutinefunction=marked.append)
        with mock.patch.dict(sys.modules, {"asgiref": types.ModuleType("asgiref"), "asgiref.sync": asgiref}):
            middleware = DjangoTraceRouteMiddleware(view)
        self.assertEqual([middleware], marked)
        answer = middleware(self.REQUEST)
        self.assertTrue(inspect.isawaitable(answer))

        async def read() -> Any:
            return await answer

        self.assertEqual("answer", asyncio.run(read()))


if __name__ == "__main__":
    unittest.main()

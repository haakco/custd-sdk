"""Records each request of a WSGI or ASGI application as a trace.

Wrap the application, so that the middleware is the outermost one. Flask, FastAPI and Starlette say which route
matched; Django needs ``DjangoTraceRouteMiddleware`` too, and any other framework calls ``set_trace_route``.
"""

from __future__ import annotations

import contextlib
import importlib
import inspect
import re
from collections.abc import Awaitable, Callable, Iterable, Iterator, MutableMapping
from typing import Any

from .tracing import (
    Trace,
    TraceOutcome,
    Tracer,
    error_type_of,
    is_failure,
    running_trace,
    set_trace_route,
    use_trace,
)

__all__ = ["DjangoTraceRouteMiddleware", "TraceASGIMiddleware", "TraceWSGIMiddleware"]

_Environ = dict[str, Any]
_WSGIApp = Callable[[_Environ, Callable[..., Any]], Iterable[bytes]]
_Scope = MutableMapping[str, Any]
_Message = MutableMapping[str, Any]
_Receive = Callable[[], Awaitable[_Message]]
_Send = Callable[[_Message], Awaitable[None]]
_ASGIApp = Callable[[_Scope, _Receive, _Send], Awaitable[None]]


class _Request:
    """One traced request, and what is known about its answer."""

    def __init__(self, trace: Trace, method: str) -> None:
        self.trace = trace
        self.status: int | None = None
        #: What the framework says, when the application did not call set_trace_route.
        self.route: str | None = None
        self._method = method

    def end(self, error: BaseException | None = None) -> None:
        with contextlib.suppress(Exception):
            failure = error if error is not None and is_failure(error) else None
            status = self.status
            if failure is not None:
                status = max(status or 0, 500)
            if status is None:
                # The client went away before there was an answer.
                self.trace.has_ended = True
                return
            route = self.trace.route or self.route
            error_type = error_type_of(failure) if failure else None
            outcome = TraceOutcome.request(self._method, route, status, error_type)
            self.trace.tracer.end(self.trace, outcome, failure)


class TraceWSGIMiddleware:
    """``app = TraceWSGIMiddleware(app, tracer)``; in Flask, wrap ``app.wsgi_app``.

    A trace ends when the server has sent the whole answer and closes it.
    """

    def __init__(self, app: _WSGIApp, tracer: Tracer) -> None:
        self._app = app
        self._tracer = tracer

    def __call__(self, environ: _Environ, start_response: Callable[..., Any]) -> Iterable[bytes]:
        trace = self._tracer.start_request(environ.get("PATH_INFO") or "/", environ.get("HTTP_TRACEPARENT"))
        if trace is None:
            return self._app(environ, start_response)
        request = _Request(trace, str(environ.get("REQUEST_METHOD")))

        def start(status: str, *arguments: Any) -> Any:
            with contextlib.suppress(Exception):
                request.status = int(status[:3])
                # Flask takes its request out of the environ before the call returns.
                request.route = _werkzeug_route(environ)
            return start_response(status, *arguments)

        try:
            with use_trace(trace):
                body = self._app(environ, start)
        except BaseException as error:
            request.end(error)
            raise
        if _is_complete(environ, body):
            request.end()
            return body
        return _TracedBody(body, request)


def _is_complete(environ: _Environ, body: Iterable[bytes]) -> bool:
    """Whether the application has no more work to do. A server sends its own file wrapper faster than an iterator."""
    file_wrapper = environ.get("wsgi.file_wrapper")
    return isinstance(body, (list, tuple)) or (isinstance(file_wrapper, type) and isinstance(body, file_wrapper))


class _TracedBody:
    """An answer that the application may still be making, with queries, while the server sends it.

    The trace is the current one only while the application runs, so nothing stays behind in the server's thread.
    """

    def __init__(self, body: Iterable[bytes], request: _Request) -> None:
        self._body = body
        self._chunks: Iterator[bytes] | None = None
        self._request = request

    def __iter__(self) -> Iterator[bytes]:
        return self

    def __next__(self) -> bytes:
        try:
            with use_trace(self._request.trace):
                if self._chunks is None:
                    self._chunks = iter(self._body)
                return next(self._chunks)
        except StopIteration:
            raise
        except BaseException as error:
            self._request.end(error)
            raise

    def close(self) -> None:
        try:
            with use_trace(self._request.trace):
                close = getattr(self._body, "close", None)
                if close is not None:
                    close()
        except BaseException as error:
            self._request.end(error)
            raise
        self._request.end()


def _werkzeug_route(environ: _Environ) -> str | None:
    """Werkzeug keeps the request in the environ, and Flask keeps the rule that matched on the request."""
    rule = getattr(environ.get("werkzeug.request"), "url_rule", None)
    template = getattr(rule, "rule", None)
    return template if isinstance(template, str) else None


class TraceASGIMiddleware:
    """``app = TraceASGIMiddleware(app, tracer)``, or ``app.add_middleware(TraceASGIMiddleware, tracer=tracer)``.

    A trace ends when the whole answer is sent, so background tasks are not a part of it.
    """

    def __init__(self, app: _ASGIApp, tracer: Tracer) -> None:
        self._app = app
        self._tracer = tracer

    async def __call__(self, scope: _Scope, receive: _Receive, send: _Send) -> None:
        trace = self._start(scope) if scope["type"] == "http" else None
        if trace is None:
            await self._app(scope, receive, send)
            return
        request = _Request(trace, str(scope.get("method")))

        async def send_and_watch(message: _Message) -> None:
            await send(message)
            if message["type"] == "http.response.start":
                request.status = message["status"]
                request.route = _starlette_route(scope)
            elif message["type"] == "http.response.body" and not message.get("more_body"):
                # Starlette raises the exception behind a 500 again after it sent the answer.
                if request.status is not None and request.status < 500:
                    request.end()

        with use_trace(trace):
            try:
                await self._app(scope, receive, send_and_watch)
            except BaseException as error:
                request.route = _starlette_route(scope)
                request.end(error)
                raise
            request.end()

    def _start(self, scope: _Scope) -> Trace | None:
        with contextlib.suppress(Exception):
            headers = [value for name, value in scope["headers"] if name.lower() == b"traceparent"]
            path = _below(scope["path"], scope.get("root_path") or "") or "/"
            return self._tracer.start_request(path, headers[0].decode("latin-1") if len(headers) == 1 else None)
        return None


def _below(path: str, root: str) -> str:
    """The path inside an application that is served below root. Servers differ in whether path holds root."""
    root = root.rstrip("/")
    return path[len(root) :] if path == root or path.startswith(root + "/") else path


def _starlette_route(scope: _Scope) -> str | None:
    with contextlib.suppress(Exception):
        return _route_with_prefix(scope)
    return None


def _route_with_prefix(scope: _Scope) -> str | None:
    """The template of the route that Starlette or FastAPI put in the scope.

    FastAPI gives the path as the router wrote it, without the prefix of ``include_router``. That prefix is read from
    the address, and only when every parameter in it is known. The path of a mounted application is left out, because
    the scope does not say which parts of it are values.
    """
    route = scope.get("route")
    template = getattr(route, "path", None)
    if not isinstance(template, str):
        return None
    pattern = getattr(route, "path_regex", None)
    path = _below(scope["path"], scope.get("root_path") or "")
    if not isinstance(pattern, re.Pattern) or pattern.match(path):
        return template or "/"
    names = {name.split(":")[0] for name in re.findall(r"{([^}]*)}", template)}
    values = {str(value): name for name, value in (scope.get("path_params") or {}).items() if name not in names}
    # The prefix ends at a slash, or at the end for a route that is the prefix itself.
    for end in [*(slash.start() for slash in re.finditer("/", path)), len(path)]:
        if pattern.match(path[end:]):
            prefix = path[:end].split("/")
            if not all(value and value in prefix for value in values):
                return template
            return "/".join(f"{{{values[part]}}}" if part in values else part for part in prefix) + template
    return template


class DjangoTraceRouteMiddleware:
    """Add ``"custd.tracing_middleware.DjangoTraceRouteMiddleware"`` first in Django's ``MIDDLEWARE``.

    It gives the trace the route that matched and the class of an exception, which Django does not tell a WSGI or ASGI
    middleware.
    """

    sync_capable = True
    async_capable = True

    def __init__(self, get_response: Callable[[Any], Any]) -> None:
        self._get_response = get_response
        self._is_async = inspect.iscoroutinefunction(get_response)
        if self._is_async:
            # Django requires asgiref, and looks for this mark.
            importlib.import_module("asgiref.sync").markcoroutinefunction(self)

    def __call__(self, request: Any) -> Any:
        if self._is_async:
            return self._answer(request)
        response = self._get_response(request)
        _set_django_route(request)
        return response

    async def _answer(self, request: Any) -> Any:
        response = await self._get_response(request)
        _set_django_route(request)
        return response

    def process_exception(self, _request: Any, exception: Exception) -> None:
        trace = running_trace()
        if trace is not None:
            trace.error_type = error_type_of(exception)


def _set_django_route(request: Any) -> None:
    match = getattr(request, "resolver_match", None)
    if match is not None:
        with contextlib.suppress(Exception):
            set_trace_route(_plain_django_route(str(match.route)))


# A group with no group in it; a bracket in a character class or after a backslash does not count.
_GROUP = re.compile(r"\((?:\?P<(\w+)>)?(?:\\.|\[\^?\]?(?:\\.|[^\]\\])*\]|[^()\[\\])*\)")


def _plain_django_route(route: str) -> str:
    """Write a route of ``re_path`` or a REST framework router as ``path`` does.

    Custd cuts a route at a question mark.
    """
    if not re.search(r"[\\(^$]", route):
        return route
    while True:
        replaced = _GROUP.sub(lambda group: f"{{{group[1] or ''}}}", route)
        if replaced == route:
            return re.sub(r"\\([^\w])|\\[AZz]|[\^$?*+]", r"\1", route)
        route = replaced

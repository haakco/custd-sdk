"""Slow page and query tracing.

A ``Tracer`` records one trace for each request or job, and sends a sample of them and every one that failed, reported
an error or was slow. ``TraceWSGIMiddleware`` and ``TraceASGIMiddleware`` in ``custd.tracing_middleware`` record
requests, and ``Tracer.job`` records jobs. Without a ``CUSTD_TRACE_KEY`` a tracer does nothing.

The current trace is in a context variable, so requests that run at the same time never mix. Nothing here raises into
the application: a lost trace is acceptable, a request that fails because of tracing is not.
"""

from __future__ import annotations

import asyncio
import contextlib
import functools
import heapq
import inspect
import json
import logging
import os
import random
import re
import secrets
import threading
import time
import urllib.parse
from collections.abc import Callable, Iterator, Mapping
from contextvars import ContextVar, Token
from dataclasses import dataclass, field
from types import TracebackType
from typing import Any, Literal, ParamSpec, Self, TypeVar, cast

from ._trace_sender import FLUSH_SECONDS, TraceDelivery, TraceSender
from ._trace_sql import MAX_INPUT_BYTES, query_text
from .transport import AdminTransport, assert_secure_or_local_http

__all__ = [
    "DEFAULT_TRACE_BASE_URL",
    "DEFAULT_TRACE_SAMPLE",
    "DEFAULT_TRACE_SLOW_MS",
    "Trace",
    "TraceConfig",
    "TraceDelivery",
    "TraceIds",
    "TraceJob",
    "TraceOutcome",
    "Tracer",
    "current_trace_ids",
    "record_trace_query",
    "report_trace_error",
    "set_trace_route",
    "trace_query",
]

DEFAULT_TRACE_BASE_URL = "https://custd.com"
DEFAULT_TRACE_SAMPLE = 0.01
DEFAULT_TRACE_SLOW_MS = 500

_KEY = re.compile(r"site_tk_[A-Za-z0-9_-]{48}")
_RELEASE = re.compile(r"[a-zA-Z0-9@._+-]{1,200}")
#: The same words in every SDK, and never a part of the key.
_INVALID_WARNING = "custd: tracing is off, because the trace key or the server URL is not valid"
_COMMIT = re.compile(r"[0-9a-fA-F]{7,40}")
_NUMBER = re.compile(r"[+-]?(?:[0-9]+\.?[0-9]*|\.[0-9]+)(?:[eE][+-]?[0-9]+)?")
_WHOLE_NUMBER = re.compile(r"[1-9][0-9]{0,8}")
_TRACEPARENT = re.compile(
    r"(?!ff)([0-9a-f]{2})-(?!0{32})([0-9a-f]{32})-(?!0{16})([0-9a-f]{16})-[0-9a-f]{2}(-.*)?", re.DOTALL
)
_HEALTH_PATH = re.compile(r"/(?:up/?|metrics/?|(?:health|ready|live)(?:z|/.*)?)", re.DOTALL)

# Any other method is the caller's own text, so it is sent as OpenTelemetry's _OTHER.
_METHODS = frozenset({"GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS", "CONNECT", "TRACE"})
_UNMATCHED = "unmatched"
# What SQLAlchemy and Django call SQL Server. Their other names are OpenTelemetry's own.
_DB_SYSTEMS = {"mssql": "microsoft.sql_server", "microsoft": "microsoft.sql_server"}

_KIND_SERVER = 2
_KIND_CLIENT = 3
_KIND_CONSUMER = 5
_STATUS_ERROR = 2

# One of the 64 spans of a trace is the request itself.
_MAX_QUERY_SPANS = 63
# A job is expected to take longer than a request, so it is slow from this many times the limit.
_JOB_SLOW_FACTOR = 10
_ERROR_TRACE = "_custd_trace_ids"

_P = ParamSpec("_P")
_R = TypeVar("_R")


@dataclass(frozen=True)
class TraceConfig:
    """The settings of a ``Tracer``. A malformed release or commit is left out, so it never turns tracing off."""

    key: str = field(repr=False)
    service_name: str
    base_url: str = DEFAULT_TRACE_BASE_URL
    environment: str | None = None
    release: str | None = None
    commit: str | None = None
    #: The part of all requests that is sent, 0 to 1.
    sample: float = DEFAULT_TRACE_SAMPLE
    #: Requests that take this long are always sent, and jobs that take 10 times this long.
    slow_ms: int = DEFAULT_TRACE_SLOW_MS
    #: Unix time in nanoseconds.
    clock: Callable[[], int] = time.time_ns
    #: From 0 up to but not including 1.
    random: Callable[[], float] = random.random
    #: As many random bytes as asked, in lower-case hexadecimal.
    new_id: Callable[[int], str] = secrets.token_hex

    def __post_init__(self) -> None:
        if not _KEY.fullmatch(self.key) or not _is_origin(self.base_url):
            raise ValueError(_INVALID_WARNING)
        if not _RELEASE.fullmatch(self.release or ""):
            object.__setattr__(self, "release", None)
        if not _COMMIT.fullmatch(self.commit or ""):
            object.__setattr__(self, "commit", None)

    @property
    def url(self) -> str:
        return self.base_url.rstrip("/") + "/v1/traces"

    @classmethod
    def from_env(
        cls,
        service_name: str,
        *,
        environment: str | None = None,
        release: str | None = None,
        commit: str | None = None,
        env: Mapping[str, str] | None = None,
    ) -> Self | None:
        """Read ``CUSTD_TRACE_KEY``, ``CUSTD_TRACE_SAMPLE``, ``CUSTD_TRACE_SLOW_MS`` and ``CUSTD_API_URL``.

        None without a key. ``environment`` is ``CUSTD_ENV``, else production, when it is not given, as it is for
        ``ErrorCaptureClient``.
        """
        values = os.environ if env is None else env
        key = values.get("CUSTD_TRACE_KEY", "").strip()
        if not key:
            return None
        return cls(
            key,
            service_name,
            base_url=values.get("CUSTD_API_URL", "").strip() or DEFAULT_TRACE_BASE_URL,
            environment=environment if environment is not None else values.get("CUSTD_ENV", "").strip() or "production",
            release=release,
            commit=commit,
            sample=_sample_from(values.get("CUSTD_TRACE_SAMPLE")),
            slow_ms=_slow_ms_from(values.get("CUSTD_TRACE_SLOW_MS")),
        )


def _is_origin(base_url: str) -> bool:
    """Whether this is a scheme, host and port only, with https unless it is this machine."""
    try:
        assert_secure_or_local_http(base_url, "base_url")
        url = urllib.parse.urlsplit(base_url)
        has_host = bool(url.hostname) and (url.port is None or url.port > 0)
    except ValueError:
        return False
    return has_host and "@" not in url.netloc and url.path in ("", "/") and not re.search(r"[?#\s]", base_url)


def _sample_from(value: str | None) -> float:
    text = (value or "").strip()
    sample = float(text) if _NUMBER.fullmatch(text) else -1.0
    return sample if 0 <= sample <= 1 else DEFAULT_TRACE_SAMPLE


def _slow_ms_from(value: str | None) -> int:
    text = (value or "").strip()
    return int(text) if _WHOLE_NUMBER.fullmatch(text) else DEFAULT_TRACE_SLOW_MS


def is_health_path(path: str) -> bool:
    """Whether this is a health check or metrics. They are asked often and say nothing about how an application runs."""
    return _HEALTH_PATH.fullmatch(path) is not None


@dataclass(frozen=True)
class TraceIds:
    """A place in a trace, as W3C traceparent names it: 32 and 16 lower-case hexadecimal characters."""

    trace_id: str
    span_id: str

    @classmethod
    def from_traceparent(cls, header: str | None) -> Self | None:
        """The caller's place in a trace, or None when the header is absent or malformed."""
        match = _TRACEPARENT.fullmatch(header or "")
        if match is None or (match[1] == "00" and match[4] is not None):
            return None
        return cls(match[2], match[3])


@dataclass(frozen=True)
class TraceOutcome:
    """What a request or a job was and how it ended."""

    kind: int
    name: str
    has_failed: bool
    error_type: str | None = None
    method: str | None = None
    route: str | None = None
    status_code: int | None = None

    @classmethod
    def request(cls, method: str, route: str | None, status_code: int, error_type: str | None = None) -> Self:
        """``route`` is the template, such as /users/{user}, and never the address. None when no route matched.

        ``status_code`` is 500 for an exception that nothing handled.
        """
        method = method if method in _METHODS else "_OTHER"
        route = route or _UNMATCHED
        return cls(_KIND_SERVER, f"{method} {route}", status_code >= 500, error_type, method, route, status_code)

    @classmethod
    def job(cls, name: str, *, has_failed: bool, error_type: str | None = None) -> Self:
        """``name`` is the job's function or class, and never text that can hold a value."""
        return cls(_KIND_CONSUMER, name, has_failed, error_type)


def error_type_of(error: BaseException) -> str:
    """The class of an exception with its module, and never its message."""
    kind = type(error)
    return kind.__qualname__ if kind.__module__ == "builtins" else f"{kind.__module__}.{kind.__qualname__}"


#: What a job raises to tell its queue to run it later or to leave it. By name, because the SDK needs none of them.
_QUEUE_SIGNALS = frozenset(
    {
        "celery.exceptions.TaskPredicate",  # Retry, Ignore and Reject
        "dramatiq.errors.Retry",
        "arq.worker.Retry",
        "arq.worker.RetryJob",
        "huey.exceptions.RetryTask",
        "huey.exceptions.CancelExecution",
    }
)


def is_failure(error: BaseException) -> bool:
    """Whether the application went wrong.

    A cancelled task, a closed generator, Ctrl-C, a normal exit and a job that asks its queue to try again are not
    failures.
    """
    if any(f"{kind.__module__}.{kind.__qualname__}" in _QUEUE_SIGNALS for kind in type(error).__mro__):
        return False
    if isinstance(error, SystemExit):
        return error.code not in (None, 0)
    return not isinstance(error, (asyncio.CancelledError, GeneratorExit, KeyboardInterrupt))


@dataclass(frozen=True)
class _Query:
    """One query of a trace. Its text still holds values: only query_text may turn it into something to send."""

    system: str
    sql: bytes
    start_ns: int
    duration_ns: int


class Trace:
    """One running request or job. It counts every query and holds the longest ones."""

    def __init__(self, tracer: Tracer, ids: TraceIds, parent_span_id: str | None, is_sampled: bool, start_ns: int):
        self.tracer = tracer
        self.ids = ids
        self.parent_span_id = parent_span_id
        self.is_sampled = is_sampled
        self.start_ns = start_ns
        self.route: str | None = None
        self.error_type: str | None = None
        self.has_reported_error = False
        self.has_ended = False
        self.query_count = 0
        self._query_ns = 0
        # Length and order first, so the shortest and then the earliest is on top.
        self._longest: list[tuple[int, int, _Query]] = []
        # One request can run queries in several threads.
        self._lock = threading.Lock()

    def add(self, query: _Query) -> None:
        with self._lock:
            self.query_count += 1
            self._query_ns += query.duration_ns
            entry = (query.duration_ns, self.query_count, query)
            if len(self._longest) < _MAX_QUERY_SPANS:
                heapq.heappush(self._longest, entry)
            elif query.duration_ns > self._longest[0][0]:
                heapq.heapreplace(self._longest, entry)

    @property
    def query_duration_ms(self) -> float:
        return round(self._query_ns / 1_000_000, 1)

    def longest_queries(self) -> list[_Query]:
        """In the order they ran."""
        return [query for _, _, query in sorted(self._longest, key=lambda entry: entry[1])]


_CURRENT: ContextVar[Trace | None] = ContextVar("custd_trace", default=None)


def running_trace() -> Trace | None:
    """The trace this code is a part of. A background task can outlive its request, and then has none."""
    trace = _CURRENT.get()
    return trace if trace is not None and not trace.has_ended else None


@contextlib.contextmanager
def use_trace(trace: Trace) -> Iterator[None]:
    """Make this the current trace inside the ``with`` block."""
    token = _CURRENT.set(trace)
    try:
        yield
    finally:
        _CURRENT.reset(token)


class Tracer:
    """Records and sends traces. Make one for each process, because it limits how many kept traces are sent a minute.

    ``config`` None means off: everything can still be called, and nothing is recorded.
    """

    def __init__(self, config: TraceConfig | None, *, transport: AdminTransport | None = None) -> None:
        self._config = config
        if config is not None:
            self._sender = TraceSender(config.clock, transport)

    @classmethod
    def from_env(
        cls,
        service_name: str,
        *,
        environment: str | None = None,
        release: str | None = None,
        commit: str | None = None,
        transport: AdminTransport | None = None,
    ) -> Self:
        """Build a tracer from the settings that ``TraceConfig.from_env`` reads.

        It is off without a key. With a key or a server URL that is not valid it is off too, and the ``custd`` logger
        gets one warning.
        """
        try:
            config = TraceConfig.from_env(service_name, environment=environment, release=release, commit=commit)
        except ValueError as error:
            logging.getLogger("custd").warning("%s", error)
            config = None
        return cls(config, transport=transport)

    @property
    def is_on(self) -> bool:
        return self._config is not None

    def start(self, traceparent: str | None = None) -> Trace | None:
        """Start a trace, or None when tracing is off.

        ``traceparent`` is the caller's W3C header. Its sampled flag is ignored: callers do not decide what is sent.
        """
        config = self._config
        if config is None:
            return None
        caller = TraceIds.from_traceparent(traceparent)
        trace_id = caller.trace_id if caller else config.new_id(16)
        return Trace(
            self,
            TraceIds(trace_id, config.new_id(8)),
            caller.span_id if caller else None,
            config.random() < config.sample,
            config.clock(),
        )

    def start_request(self, path: str, traceparent: str | None) -> Trace | None:
        """Start the trace of a request. None for a health check, and inside a trace that this request is a part of."""
        with contextlib.suppress(Exception):
            if self.is_on and running_trace() is None and not is_health_path(path):
                return self.start(traceparent)
        return None

    def record_query(self, trace: Trace, system: str, sql: str | bytes, duration_ms: float) -> None:
        """Add a query that just ended. Its values are taken out before anything is sent."""
        if self._config is None:
            return
        # Cut before it is encoded: a character is at least one byte.
        start = sql[:MAX_INPUT_BYTES]
        text = (start if isinstance(start, bytes) else start.encode("utf-8", "replace"))[:MAX_INPUT_BYTES]
        duration_ns = max(0, round(duration_ms * 1_000_000))
        trace.add(_Query(_DB_SYSTEMS.get(system, system), text, self._config.clock() - duration_ns, duration_ns))

    def report_error(self, trace: Trace) -> TraceIds | None:
        """Keep a trace because an error was captured in it, also when the request ends well.

        Returns the ids for the error, or None when this minute's limit leaves no room for the trace.
        """
        trace.has_reported_error = True
        return trace.ids if trace.is_sampled or self._sender.has_room(take=False) else None

    def finish(self, trace: Trace, outcome: TraceOutcome) -> TraceDelivery | None:
        """End a trace without sending it. None when it is not to be sent."""
        config = self._config
        if config is None or trace.has_ended:
            return None
        trace.has_ended = True
        end_ns = config.clock()
        kept = None
        if not trace.is_sampled:
            kept = _reason_to_keep(config, trace, outcome, end_ns)
            if kept is None or not self._sender.has_room(take=True):
                return None
        return TraceDelivery(
            config.url,
            {"Authorization": f"Bearer {config.key}", "Content-Type": "application/json"},
            _encode(config, trace, outcome, end_ns, kept),
        )

    def end(self, trace: Trace, outcome: TraceOutcome, error: BaseException | None = None) -> None:
        """End a trace and send it in the background, when it is one to send."""
        with contextlib.suppress(Exception):
            delivery = self.finish(trace, outcome)
            if error is not None:
                # What catches this error reports it after the trace has ended.
                setattr(error, _ERROR_TRACE, trace.ids if delivery else None)
            if delivery is not None:
                self._sender.enqueue(delivery)

    def job(self, name: str) -> TraceJob:
        """Record a job. Use it as ``with tracer.job("SendInvoice"):`` or ``@tracer.job("SendInvoice")``.

        ``name`` is the job's function or class, and never text that can hold a value. A job that runs inside a request
        or another job is a part of that one.
        """
        return TraceJob(self, name)

    def flush(self, timeout: float = FLUSH_SECONDS) -> bool:
        """Wait until every finished trace was tried. A normal exit of the process does this by itself."""
        return self._config is None or self._sender.flush(timeout)


def _leave_trace_to_parent() -> None:
    """A forked child does not end the trace it was forked in, because its parent does."""
    trace = _CURRENT.get()
    if trace is not None:
        trace.has_ended = True


if hasattr(os, "register_at_fork"):  # Windows has no fork
    os.register_at_fork(after_in_child=_leave_trace_to_parent)


class TraceJob:
    """What ``Tracer.job`` returns: a context manager, and a decorator for functions and coroutine functions."""

    def __init__(self, tracer: Tracer, name: str) -> None:
        self._tracer = tracer
        self._name = name
        self._trace: Trace | None = None
        self._token: Token[Trace | None] | None = None

    def __enter__(self) -> Self:
        with contextlib.suppress(Exception):
            self._trace = self._tracer.start() if running_trace() is None else None
            if self._trace is not None:
                self._token = _CURRENT.set(self._trace)
        return self

    def __exit__(
        self, kind: type[BaseException] | None, error: BaseException | None, traceback: TracebackType | None
    ) -> Literal[False]:
        trace, token = self._trace, self._token
        self._trace = self._token = None
        if trace is not None:
            failure = error if error is not None and is_failure(error) else None
            error_type = error_type_of(failure) if failure else None
            outcome = TraceOutcome.job(self._name, has_failed=failure is not None, error_type=error_type)
            self._tracer.end(trace, outcome, failure)
        if token is not None:
            with contextlib.suppress(ValueError):  # a generator can be closed in another context
                _CURRENT.reset(token)
        return False

    def __call__(self, function: Callable[_P, _R]) -> Callable[_P, _R]:
        # Each call is a job of its own, also when calls overlap.
        if inspect.iscoroutinefunction(function):

            @functools.wraps(function)
            async def run_async(*args: _P.args, **kwargs: _P.kwargs) -> Any:
                with TraceJob(self._tracer, self._name):
                    return await function(*args, **kwargs)

            return cast(Callable[_P, _R], run_async)

        @functools.wraps(function)
        def run(*args: _P.args, **kwargs: _P.kwargs) -> _R:
            with TraceJob(self._tracer, self._name):
                return function(*args, **kwargs)

        return run


def current_trace_ids() -> TraceIds | None:
    """The ids of the current trace, for example for a log line. The trace itself may not be sent."""
    trace = running_trace()
    return trace.ids if trace else None


def set_trace_route(template: str) -> None:
    """Name the current request's route, for a framework that does not say it.

    ``template`` is the pattern, such as /users/{user}, and never the address.
    """
    trace = running_trace()
    if trace is not None:
        with contextlib.suppress(Exception):
            trace.route = "/" + template.lstrip("/")


def record_trace_query(system: str, sql: str | bytes, duration_ms: float) -> None:
    """Add a query that just ended to the current trace. Without a current trace this does nothing.

    ``system`` is the OpenTelemetry db.system.name, such as postgresql; SQLAlchemy's ``dialect.name`` and Django's
    ``connection.vendor`` work too. ``sql`` is the query as the database got it: its values are taken out.
    """
    trace = running_trace()
    if trace is not None:
        with contextlib.suppress(Exception):
            trace.tracer.record_query(trace, system, sql, duration_ms)


@contextlib.contextmanager
def trace_query(system: str, sql: str | bytes) -> Iterator[None]:
    """Time the query that runs inside the ``with`` block and add it to the current trace, also when it fails::

    with trace_query("postgresql", sql):
        cursor.execute(sql, parameters)
    """
    started = time.perf_counter()
    try:
        yield
    finally:
        record_trace_query(system, sql, (time.perf_counter() - started) * 1000)


def report_trace_error(error: BaseException) -> TraceIds | None:
    """Keep the trace that this error happened in, and return its place there for the captured error.

    ``ErrorCaptureClient.capture_exception`` calls this by itself. None when there is no trace or no room for it.
    """
    with contextlib.suppress(Exception):
        trace = running_trace()
        if trace is None:
            ids = getattr(error, _ERROR_TRACE, None)
            return ids if isinstance(ids, TraceIds) else None
        trace.error_type = error_type_of(error)
        return trace.tracer.report_error(trace)
    return None


def _reason_to_keep(config: TraceConfig, trace: Trace, outcome: TraceOutcome, end_ns: int) -> str | None:
    """Why a trace is sent that chance did not pick. Custd leaves these out of rates."""
    if outcome.has_failed or trace.has_reported_error:
        return "error"
    slow_ms = config.slow_ms * (_JOB_SLOW_FACTOR if outcome.kind == _KIND_CONSUMER else 1)
    return "slow" if end_ns - trace.start_ns >= slow_ms * 1_000_000 else None


def _encode(config: TraceConfig, trace: Trace, outcome: TraceOutcome, end_ns: int, kept: str | None) -> bytes:
    """Write a finished trace as an OTLP/HTTP JSON request."""
    root = _span(
        trace.ids,
        trace.parent_span_id,
        outcome.name,
        outcome.kind,
        (trace.start_ns, end_ns),
        {
            "http.route": outcome.route,
            "http.request.method": outcome.method,
            "http.response.status_code": outcome.status_code,
            "error.type": (outcome.error_type or trace.error_type) if outcome.has_failed else None,
            "db.query.count": trace.query_count,
            "db.duration_ms": trace.query_duration_ms,
            "custd.trace.kept": kept,
        },
    )
    if outcome.has_failed:
        root["status"] = {"code": _STATUS_ERROR}
    queries = [
        _span(
            TraceIds(trace.ids.trace_id, config.new_id(8)),
            trace.ids.span_id,
            query.system,
            _KIND_CLIENT,
            (query.start_ns, query.start_ns + query.duration_ns),
            {
                "db.system.name": query.system,
                "db.query.text": query_text(query.system, query.sql),
                "custd.trace.kept": kept,
            },
        )
        for query in trace.longest_queries()
    ]
    resource = _attributes(
        {
            "service.name": config.service_name,
            "service.version": config.release,
            "deployment.environment.name": config.environment,
            "vcs.ref.head.revision": config.commit,
            "telemetry.sdk.name": "custd",
        }
    )
    scope = {"spans": [root, *queries]}
    body = {"resourceSpans": [{"resource": {"attributes": resource}, "scopeSpans": [scope]}]}
    return json.dumps(body, ensure_ascii=False, separators=(",", ":")).encode("utf-8", "replace")


def _span(
    ids: TraceIds,
    parent_span_id: str | None,
    name: str,
    kind: int,
    times_ns: tuple[int, int],
    attributes: dict[str, str | int | float | None],
) -> dict[str, Any]:
    start_ns, end_ns = times_ns
    span: dict[str, Any] = {"traceId": ids.trace_id, "spanId": ids.span_id}
    if parent_span_id is not None:
        span["parentSpanId"] = parent_span_id
    return span | {
        "name": name,
        "kind": kind,
        "startTimeUnixNano": str(start_ns),
        # The system clock can be set back while a request runs, and Custd refuses a span that ends before it starts.
        "endTimeUnixNano": str(max(start_ns, end_ns)),
        "attributes": _attributes(attributes),
    }


def _attributes(values: Mapping[str, str | int | float | None]) -> list[dict[str, Any]]:
    """None and empty values are left out."""
    return [{"key": key, "value": _value(value)} for key, value in values.items() if value is not None and value != ""]


def _value(value: str | int | float) -> dict[str, str | float]:
    if isinstance(value, str):
        return {"stringValue": value}
    return {"intValue": str(value)} if isinstance(value, int) else {"doubleValue": value}

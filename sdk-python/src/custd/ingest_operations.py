"""Ingest-api operations beside event sending.

``client.admin.ingest`` reprocesses rejected events, reads monitoring and data-path
diagnostics, runs the legacy cleanup and integrity checks, and plans and runs scoped
generated-data cleanup jobs. ``client.admin.get_account`` reads the caller's account document.

The module functions are the credential-free collector routes: ``collect_event`` and
``collect_events`` send browser events with a Site's public write key, ``ErrorCaptureClient``
sends an exception or relays allowlisted error metadata to the Sentry-compatible envelope route,
``MobileErrorCaptureClient`` sends a mobile app's errors from before sign-in, and
``read_shared_site_report`` and ``read_auth_domain_monitoring_inventory`` read with a share token
or a monitoring key as their only authority.
"""

from __future__ import annotations

import hashlib
import json
import os
import re
import threading
import time
import uuid
from collections.abc import Callable, Mapping
from datetime import UTC, datetime
from http.client import HTTPException
from typing import Any, Literal, NotRequired, Self, TypedDict, cast

from ._error_frames import FrameReader
from ._error_resend import SendAnswer, error_resender
from ._wire import PUBLIC_TIMEOUT_SECONDS, PublicCaller, answer, decode, send
from .client import EventEnvelope, apply_environment_label, prepare_event, validate_event
from .errors import RequestError, RetryableError, ValidationError
from .ingest_types import (
    EventIngestReceipt,
    MobileErrorFrame,
    MobileErrorPlatform,
    MobileErrorReport,
    SendEventsResponse,
)
from .tracing import report_trace_error
from .transport import (
    AdminTransport,
    TransportResult,
    assert_secure_or_local_http,
    default_admin_transport,
    header,
    no_redirect_transport,
)
from .version import VERSION

__all__ = [
    "DEFAULT_CUSTD_API_URL",
    "ERROR_CAPTURE_DEFAULT_REFILL_PER_MINUTE",
    "ERROR_CAPTURE_MAX_BYTES",
    "ERROR_CAPTURE_MAX_CAPTURES",
    "ERROR_CAPTURE_MAX_CONCURRENT",
    "ERROR_CAPTURE_MAX_MESSAGE_LENGTH",
    "ERROR_CAPTURE_MODES",
    "ERROR_CAPTURE_PLATFORMS",
    "ERROR_CAPTURE_TIMEOUT_SECONDS",
    "ErrorCaptureClient",
    "ErrorCaptureEvent",
    "ErrorCaptureFrame",
    "ErrorCaptureResult",
    "MAX_COLLECT_BATCH",
    "MobileErrorCaptureClient",
    "MobileErrorCaptureResult",
    "collect_event",
    "collect_events",
    "hash_user_key",
    "scrub_error_message",
]


MAX_COLLECT_BATCH = 1000


class ErrorCaptureFrame(TypedDict):
    filename: str
    lineno: int
    colno: NotRequired[int]
    # The function with its class, such as Store.pay.
    function: NotRequired[str]
    # True for the application's own code, false for a dependency. Left out when the sender cannot tell.
    in_app: NotRequired[bool]


class ErrorCaptureEvent(TypedDict):
    eventId: NotRequired[str]
    platform: str
    exceptionType: str
    frames: list[ErrorCaptureFrame]
    mode: str
    # The client's configured environment and release replace whatever the event carries.
    environment: NotRequired[str]
    release: NotRequired[str]
    correlationId: NotRequired[str]
    message: NotRequired[str]
    userKeyHash: NotRequired[str]
    # The W3C trace and span the error happened in.
    traceId: NotRequired[str]
    spanId: NotRequired[str]


class ErrorCaptureResult(TypedDict):
    """What became of one report. ``willResend``: this try failed, and the client sends the report again itself."""

    outcome: str
    status: NotRequired[int]
    willResend: NotRequired[Literal[True]]


class MobileErrorCaptureResult(TypedDict):
    """What became of one report.

    ``status`` is absent when Custd did not answer. ``eventId`` comes with an accepted report and
    ``retryAfterSeconds`` with a limited one. ``willResend`` means that this try failed, and that the client sends the
    report again itself.
    """

    outcome: Literal["accepted", "limited", "rejected", "unavailable"]
    status: NotRequired[int]
    eventId: NotRequired[str]
    retryAfterSeconds: NotRequired[int]
    willResend: NotRequired[Literal[True]]


def collect_event(
    api_base_url: str,
    event: EventEnvelope,
    *,
    write_key: str,
    origin: str,
    timeout: float = PUBLIC_TIMEOUT_SECONDS,
    transport: AdminTransport | None = None,
) -> EventIngestReceipt:
    """Send one browser event with a Site's public write key; no client credential is sent."""
    (prepared,) = _confirmed_events([event])
    body = _collect(api_base_url, "/api/v1/collect/events", prepared, write_key, origin, timeout, transport)
    receipt = decode(EventIngestReceipt, body)
    if receipt.get("success") is not True or receipt.get("eventUuid") != prepared["eventUuid"]:
        raise ValidationError("custd: collector response does not acknowledge the sent event")
    return receipt


def collect_events(
    api_base_url: str,
    events: list[EventEnvelope],
    *,
    write_key: str,
    origin: str,
    timeout: float = PUBLIC_TIMEOUT_SECONDS,
    transport: AdminTransport | None = None,
) -> SendEventsResponse:
    """Send a batch of browser events and return each event's outcome; partial rejection is valid."""
    prepared = _confirmed_events(events)
    payload = {"events": prepared}
    body = _collect(api_base_url, "/api/v1/collect/events/batch", payload, write_key, origin, timeout, transport)
    response = decode(SendEventsResponse, body)
    sent = {event["eventUuid"] for event in prepared}
    reported = [result.get("eventUuid") for result in response["results"]]
    if len(reported) != len(sent) or set(reported) != sent:
        raise ValidationError("custd: collector response does not report every sent event")
    return response


def _confirmed_events(events: list[EventEnvelope]) -> list[EventEnvelope]:
    """Fill, validate and label a 1 to 1000 event batch, as every confirmed send does."""
    if not 1 <= len(events) <= MAX_COLLECT_BATCH:
        raise ValidationError(f"custd: a collector batch must contain 1 to {MAX_COLLECT_BATCH} events")
    prepared = []
    for index, event in enumerate(events):
        filled = prepare_event(event)
        try:
            validate_event(filled)
        except ValidationError as error:
            raise ValidationError(f"custd: event {index}: {error}") from error
        apply_environment_label(filled, None)
        prepared.append(filled)
    if len({event["eventUuid"] for event in prepared}) != len(prepared):
        raise ValidationError("custd: batch contains duplicate eventUuid")
    return prepared


def _collect(
    api_base_url: str,
    path: str,
    payload: dict[str, Any],
    write_key: str,
    origin: str,
    timeout: float,
    transport: AdminTransport | None,
) -> object:
    if not write_key.startswith("site_pk_") or not origin.strip():
        raise ValueError("custd: collector requires a site_pk_ write key and an allowed origin")
    headers = {"Authorization": f"Bearer {write_key}", "Origin": origin}
    return send(PublicCaller(api_base_url, timeout, transport), "POST", path, body=payload, headers=headers)


DEFAULT_CUSTD_API_URL = "https://api.custd.com"
ERROR_CAPTURE_PLATFORMS = ("javascript", "go", "python")
_CAPTURE_MAX_FRAMES = 24
ERROR_CAPTURE_MODES = ("handled", "unhandled")
ERROR_CAPTURE_MAX_CAPTURES = 20
ERROR_CAPTURE_DEFAULT_REFILL_PER_MINUTE = 20
ERROR_CAPTURE_MAX_CONCURRENT = 4
ERROR_CAPTURE_MAX_MESSAGE_LENGTH = 1024
_SCRUB_MAX_INPUT_LENGTH = 4096
ERROR_CAPTURE_MAX_BYTES = 16384
ERROR_CAPTURE_TIMEOUT_SECONDS = 2.0
_CAPTURE_KEY = re.compile(r"^site_pk_[A-Za-z0-9_-]{32,128}$")
_CAPTURE_ENVIRONMENT = re.compile(r"^[a-zA-Z0-9._-]{1,64}$")
_CAPTURE_RELEASE = re.compile(r"^[a-zA-Z0-9@._+-]{1,200}$")
_CAPTURE_TYPE = re.compile(r"^[A-Za-z_$][A-Za-z0-9_$.]{0,127}$")
_CAPTURE_FILENAME = re.compile(r"(?:[A-Za-z0-9_.+\[\]-]+/)*[A-Za-z0-9_.+\[\]-]{1,128}\.(go|py|[cm]?js|jsx|tsx?|bundle)")
_CAPTURE_MAX_FILENAME_LENGTH = 256
_CAPTURE_FUNCTION = re.compile(r"[A-Za-z0-9_.$*/#<>(){}\[\]-]{1,200}")
_CAPTURE_ID = re.compile(r"^[a-f0-9]{32}$")
_CAPTURE_SPAN_ID = re.compile(r"^[a-f0-9]{16}\Z")
_CAPTURE_CORRELATION = re.compile(r"^[0-7][0-9A-HJKMNP-TV-Z]{25}$")
_CAPTURE_USER_KEY_HASH = re.compile(r"^[a-f0-9]{64}$")
MOBILE_ERROR_KEY_HEADER = "X-Custd-Mobile-Key"
MOBILE_ERROR_PLATFORMS: tuple[MobileErrorPlatform, ...] = ("javascript", "react-native", "ios", "android")
MOBILE_ERROR_MAX_FRAMES = 24
_MOBILE_KEY = re.compile(r"site_mk_[A-Za-z0-9_-]{32,128}")
_MOBILE_FUNCTION = re.compile(r"[A-Za-z0-9_.$<>:/\[\]()+-]{1,128}")
_MOBILE_MAX_FILENAME_BYTES = 256
_MOBILE_UNSAFE_FILENAME = re.compile(r"[\x00-\x1f\x7f?#]|://|^[/\\]|^.:|(?:^|[/\\])\.\.(?:[/\\]|$)", re.DOTALL)
_SCRUB_SECRET_PATTERNS = (
    re.compile(r"site_pk_[A-Za-z0-9_-]+"),
    re.compile(r"""(?i)bearer\s+[^\s"',;]+"""),
    re.compile(r"\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b"),
    re.compile(r"\b(?:sk|pk|rk)_(?:live|test|pk)_[A-Za-z0-9_-]+\b"),
    re.compile(r"\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{16,}\b"),
    re.compile(
        r"(?i)\b(?:api[_-]?key|access[_-]?token|refresh[_-]?token|id[_-]?token|client[_-]?secret|token|secret|password)"
        r"\s*[:=]\s*[^\s,;'\"]+"
    ),
)
_SCRUB_AUTHORIZATION = re.compile(
    r"""(?i)\b((?:proxy-)?authorization\\?["']?\s*[:=]>?\s*)"""
    r"""(?:"[^"]*"|'[^']*'|\\?["']?(?:(?:bearer|basic|digest|negotiate|token|apikey)\s+)?[^\s"',;&)\\]+)"""
)
# The query, location and phone patterns are the same in every SDK.
_SCRUB_URL_QUERY = re.compile(r"""([A-Za-z][A-Za-z0-9+.-]{1,30}://[^\s?"'<>`]*)\?[^\s"'<>`]+""")
_SCRUB_PATH_QUERY = re.compile(r"""([A-Za-z0-9_/.~%-])\?[A-Za-z0-9_.%~\[\]-]+=[^\s"'<>`]*""")
_SCRUB_LOCATION = re.compile(
    r"(^|[^A-Za-z0-9_.])(?:[-+]?[0-9]{1,3}\.[0-9]{4,}(?:\s{0,3},\s{0,3}|\s{1,3})[-+]?[0-9]{1,3}\.[0-9]{2,}"
    r"|[-+]?[0-9]{1,3}\.[0-9]{2,}(?:\s{0,3},\s{0,3}|\s{1,3})[-+]?[0-9]{1,3}\.[0-9]{4,})\b",
    re.ASCII,
)
_SCRUB_INTERNATIONAL_PHONE = re.compile(
    r"(^|[^A-Za-z0-9_.+-])(?:"
    r"\+[1-9][0-9]{0,2}[ -]?\([0-9]{1,4}\)[ -]?[0-9]{2,4}(?:[ -][0-9]{2,7}){1,4}"
    r"|\+[1-9][0-9]{0,2}\)?[ -](?:[0-9]{1,4}(?:[ -][0-9]{2,4}){2,4}|[0-9]{2,4}[ -][0-9]{4,9}|[0-9]{7,12})"
    r"|\+[2-9][0-9]{3,6}(?:(?:[ -][0-9]{3,4}){2}|[ -][0-9]{5,9})"
    r"|\+1[2-9][0-9]{2}[ -][0-9]{3}[ -][0-9]{4}"
    r")\b",
    re.ASCII,
)
_SCRUB_NATIONAL_PHONE = re.compile(
    r"(^|[^A-Za-z0-9_.+-])(?:"
    r"\(?0[0-9]{1,4}\)?[ -][0-9]{3,4}[ -][0-9]{3,4}"
    r"|\(?0[0-9]{2,4}\)?[ -][0-9]{6,9}"
    r"|0[1-9](?:[ -][0-9]{2}){4}"
    r"|(?:\([0-9]{3}\) ?|[0-9]{3}[ -])[0-9]{3}[ -][0-9]{4}"
    r")\b",
    re.ASCII,
)
_SCRUB_EMAIL = re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}")
_SCRUB_LONG_DIGITS = re.compile(r"\d{8,}")


def hash_user_key(user_key: str) -> str:
    """Return the lowercase SHA-256 hex digest of a trimmed user key."""
    trimmed = user_key.strip()
    if not trimmed:
        raise ValueError("custd: user key must not be empty")
    return hashlib.sha256(trimmed.encode("utf-8")).hexdigest()


def scrub_error_message(message: str) -> str:
    """Scrub secrets and common personal data from an error message and cap at 1024 chars.

    Names and street addresses are not recognized.
    """
    # A lone surrogate (from a message cut elsewhere) cannot be encoded for delivery.
    scrubbed = message[:_SCRUB_MAX_INPUT_LENGTH].encode("utf-8", "replace").decode("utf-8")
    scrubbed = _SCRUB_AUTHORIZATION.sub(r"\1[redacted]", scrubbed)
    for pattern in _SCRUB_SECRET_PATTERNS:
        scrubbed = pattern.sub("[redacted]", scrubbed)
    scrubbed = _SCRUB_EMAIL.sub("[email]", scrubbed)
    scrubbed = _SCRUB_URL_QUERY.sub(r"\1?[query]", scrubbed)
    scrubbed = _SCRUB_PATH_QUERY.sub(r"\1?[query]", scrubbed)
    scrubbed = _SCRUB_LOCATION.sub(r"\1[location]", scrubbed)
    scrubbed = _SCRUB_INTERNATIONAL_PHONE.sub(r"\1[phone]", scrubbed)
    scrubbed = _SCRUB_NATIONAL_PHONE.sub(r"\1[phone]", scrubbed)
    scrubbed = _SCRUB_LONG_DIGITS.sub("[number]", scrubbed)
    return scrubbed.strip()[:ERROR_CAPTURE_MAX_MESSAGE_LENGTH]


class ErrorCaptureClient:
    """Relays allowlisted error metadata to the collector's error envelope route.

    By default only the exception type, code locations and mode are sent, never a message. Opt in
    to scrubbed, capped error messages with ``include_error_message=True``. The client uses a
    thread-safe refilling 20-capture burst bucket with at most four concurrent sends, and reports
    capture failures as outcomes rather than exceptions. A report that got no answer, 429 or 5xx is sent
    again from a background thread, at most three times.

    ``repo_root`` is the application's folder on this machine: file paths are sent relative to it, and
    never in full. ``repo_path`` is where that folder lies in the repository, when it is not its root.
    """

    def __init__(
        self,
        base_url: str,
        *,
        write_key: str,
        environment: str,
        release: str | None = None,
        include_error_message: bool = False,
        refill_per_minute: int = ERROR_CAPTURE_DEFAULT_REFILL_PER_MINUTE,
        now: Callable[[], float] | None = None,
        transport: AdminTransport | None = None,
        repo_root: str | None = None,
        repo_path: str | None = None,
    ) -> None:
        self._base_url = base_url.rstrip("/")
        assert_secure_or_local_http(self._base_url, "base_url")
        if (
            not _CAPTURE_KEY.match(write_key)
            or not _CAPTURE_ENVIRONMENT.match(environment)
            or (release is not None and not _CAPTURE_RELEASE.match(release))
        ):
            raise ValueError("custd: invalid error capture configuration")
        rate = refill_per_minute if refill_per_minute > 0 else ERROR_CAPTURE_DEFAULT_REFILL_PER_MINUTE
        self._write_key = write_key
        self._environment = environment
        self._release = release
        self._include_error_message = include_error_message
        self._frames = FrameReader(repo_root, repo_path)
        self._transport = transport or default_admin_transport
        self._now: Callable[[], float] = now or time.monotonic
        self._refill_per_second = rate / 60.0
        self._tokens = float(ERROR_CAPTURE_MAX_CAPTURES)
        self._last_refill = self._now()
        self._concurrent = 0
        self._lock = threading.Lock()

    @classmethod
    def from_env(
        cls,
        *,
        environment: str | None = None,
        release: str | None = None,
        include_error_message: bool = False,
        refill_per_minute: int = ERROR_CAPTURE_DEFAULT_REFILL_PER_MINUTE,
        now: Callable[[], float] | None = None,
        transport: AdminTransport | None = None,
        repo_root: str | None = None,
        repo_path: str | None = None,
    ) -> Self:
        """Build a client from ``CUSTD_ERROR_WRITE_KEY`` and ``CUSTD_API_URL`` environment variables."""
        write_key = os.environ.get("CUSTD_ERROR_WRITE_KEY", "").strip()
        if not write_key:
            raise ValueError("custd: CUSTD_ERROR_WRITE_KEY is required")
        base_url = os.environ.get("CUSTD_API_URL", "").strip() or DEFAULT_CUSTD_API_URL
        env = environment if environment is not None else (os.environ.get("CUSTD_ENV", "").strip() or "production")
        return cls(
            base_url,
            write_key=write_key,
            environment=env,
            release=release,
            include_error_message=include_error_message,
            refill_per_minute=refill_per_minute,
            now=now,
            transport=transport,
            repo_root=repo_root,
            repo_path=repo_path,
        )

    def _try_acquire(self) -> bool:
        with self._lock:
            current = self._now()
            elapsed = current - self._last_refill
            if elapsed > 0:
                self._tokens = min(
                    float(ERROR_CAPTURE_MAX_CAPTURES),
                    self._tokens + elapsed * self._refill_per_second,
                )
                self._last_refill = current
            if self._tokens < 1.0 or self._concurrent >= ERROR_CAPTURE_MAX_CONCURRENT:
                return False
            self._tokens -= 1.0
            self._concurrent += 1
            return True

    def _release_slot(self) -> None:
        with self._lock:
            self._concurrent -= 1

    def capture_exception(
        self, error: BaseException, *, mode: str = "handled", trace_id: str | None = None, span_id: str | None = None
    ) -> ErrorCaptureResult:
        """Send one exception's type and code locations, never its arguments or local variables.

        ``trace_id`` and ``span_id`` name the W3C trace it happened in, so Custd can show the request that failed. A
        malformed value is ignored. Without them, an error in a request or job that a ``Tracer`` records gets the
        ids of that trace, which is then kept.
        """
        if trace_id is None and (place := report_trace_error(error)):
            trace_id, span_id = place.trace_id, place.span_id
        name = type(error).__name__
        event = ErrorCaptureEvent(
            platform="python",
            exceptionType=name if _CAPTURE_TYPE.fullmatch(name) else "Exception",
            frames=[frame for frame in self._frames.read(error.__traceback__) if _valid_frame(frame)][
                -_CAPTURE_MAX_FRAMES:
            ],
            mode=mode,
            message=_error_text(error) if self._include_error_message else "",
        )
        if trace_id and _CAPTURE_ID.fullmatch(trace_id):
            event["traceId"] = trace_id
            if span_id and _CAPTURE_SPAN_ID.fullmatch(span_id):
                event["spanId"] = span_id
        return self.capture_event(event)

    def capture_event(self, event: ErrorCaptureEvent) -> ErrorCaptureResult:
        """Validate the relayed metadata and post it as one envelope with this client's Site key."""
        event = {**event, "environment": self._environment}
        if self._release is not None:
            event["release"] = self._release
        if not _valid_capture(event):
            return ErrorCaptureResult(outcome="rejected")
        if not self._try_acquire():
            return ErrorCaptureResult(outcome="limited")
        try:
            body = self._envelope(event)
            if len(body) > ERROR_CAPTURE_MAX_BYTES:
                return ErrorCaptureResult(outcome="limited")
            url = self._base_url + "/api/v1/errors/api/1/envelope/"
            answer = _try_to_send(self._transport, url, body, {"Content-Type": "text/plain"})
            result = ErrorCaptureResult(outcome="unavailable")
            if (status := _status_of(answer)) is not None:
                result = ErrorCaptureResult(outcome="accepted" if 200 <= status < 300 else "rejected", status=status)
            if _will_resend(answer, self._transport, url, body, {"Content-Type": "text/plain"}):
                result["willResend"] = True
            return result
        finally:
            self._release_slot()

    def _envelope(self, event: ErrorCaptureEvent) -> bytes:
        event_id = event.get("eventId") or uuid.uuid4().hex
        scheme, host = self._base_url.split("://", 1)
        header = {"event_id": event_id, "dsn": f"{scheme}://{self._write_key}@{host}/api/v1/errors/1"}
        exception: dict[str, Any] = {
            "type": event["exceptionType"],
            "mechanism": {"handled": event["mode"] != "unhandled"},
            "stacktrace": {"frames": list(event["frames"])},
        }
        payload: dict[str, Any] = {
            "event_id": event_id,
            "timestamp": datetime.now(UTC).isoformat().replace("+00:00", "Z"),
            "platform": event["platform"],
            "level": "error",
            "environment": event["environment"],
            "sdk": {"name": "custd.python", "version": VERSION},
            "exception": {"values": [exception]},
        }
        if event.get("release"):
            payload["release"] = event["release"]
        if event.get("correlationId"):
            payload["tags"] = {"correlation_id": event["correlationId"]}
        message = scrub_error_message(event.get("message") or "") if self._include_error_message else ""
        if message:
            payload["message"] = message
            exception["value"] = message
        if trace_id := event.get("traceId"):
            trace = {"trace_id": trace_id}
            if span_id := event.get("spanId"):
                trace["span_id"] = span_id
            payload["contexts"] = {"trace": trace}
        if event.get("userKeyHash"):
            payload["user"] = {"id": event["userKeyHash"]}
        lines = [json.dumps(header), json.dumps({"type": "event"}), json.dumps(payload, ensure_ascii=False)]
        return "\n".join(lines).encode("utf-8")


def _try_to_send(
    transport: AdminTransport, url: str, body: dict[str, Any] | bytes, headers: dict[str, str]
) -> TransportResult | None:
    """Send a report once. None when no answer came."""
    try:
        return transport("POST", url, body, headers, ERROR_CAPTURE_TIMEOUT_SECONDS)
    except (OSError, HTTPException, RequestError, RetryableError):
        return None


def _status_of(answer: TransportResult | None) -> int | None:
    return None if answer is None else int(answer["status"])


def _will_resend(
    first: TransportResult | None,
    transport: AdminTransport,
    url: str,
    body: dict[str, Any] | bytes,
    headers: dict[str, str],
) -> bool:
    def read(answer: TransportResult | None) -> SendAnswer:
        return SendAnswer(_status_of(answer), header((answer or {}).get("headers"), "retry-after"))

    def send() -> SendAnswer:
        try:
            return read(_try_to_send(transport, url, body, headers))
        except Exception:  # an application's own transport may raise anything, and nobody could catch it here
            return SendAnswer()

    return error_resender.offer(read(first), send)


def _error_text(error: BaseException) -> str:
    try:
        return str(error)
    except Exception:  # an exception's own __str__ must not replace the error being reported
        return ""


def _valid_capture(event: ErrorCaptureEvent) -> bool:
    optional = (
        (event.get("release"), _CAPTURE_RELEASE),
        (event.get("eventId"), _CAPTURE_ID),
        (event.get("correlationId"), _CAPTURE_CORRELATION),
        (event.get("userKeyHash"), _CAPTURE_USER_KEY_HASH),
        (event.get("traceId"), _CAPTURE_ID),
        (event.get("spanId"), _CAPTURE_SPAN_ID),
    )
    if (
        event.get("platform") not in ERROR_CAPTURE_PLATFORMS
        or event.get("mode") not in ERROR_CAPTURE_MODES
        or not _CAPTURE_TYPE.match(str(event.get("exceptionType", "")))
        or not _CAPTURE_ENVIRONMENT.match(str(event.get("environment", "")))
        or any(value and not pattern.match(str(value)) for value, pattern in optional)
        or len(event.get("frames", [])) > _CAPTURE_MAX_FRAMES
        or not isinstance(event.get("message") or "", str)
    ):
        return False
    return all(_valid_frame(cast(dict[str, Any], frame)) for frame in event.get("frames", []))


def _safe_frame_path(path: str) -> bool:
    return (
        len(path) <= _CAPTURE_MAX_FILENAME_LENGTH
        and ".." not in path.split("/")
        and bool(_CAPTURE_FILENAME.fullmatch(path))
    )


def _valid_frame(frame: dict[str, Any]) -> bool:
    lineno = frame.get("lineno")
    colno = frame.get("colno", 0)
    function = frame.get("function")
    return (
        _safe_frame_path(str(frame.get("filename", "")))
        and (function is None or (isinstance(function, str) and bool(_CAPTURE_FUNCTION.fullmatch(function))))
        and isinstance(frame.get("in_app", False), bool)
        and isinstance(lineno, int)
        and 1 <= lineno <= 1_000_000
        and isinstance(colno, int)
        and 0 <= colno <= 2**31 - 1
    )


class MobileErrorCaptureClient:
    """Sends a mobile app's errors from before sign-in, with a Site's ``site_mk_`` mobile error key.

    Like ``ErrorCaptureClient`` it reports failures as outcomes, not exceptions, and sends a failed report again.
    """

    def __init__(self, base_url: str, *, mobile_key: str, transport: AdminTransport | None = None) -> None:
        self._base_url = base_url.rstrip("/")
        assert_secure_or_local_http(self._base_url, "base_url")
        if not _MOBILE_KEY.fullmatch(mobile_key):
            raise ValueError("custd: mobile_key must be a site_mk_ mobile error key")
        self._mobile_key = mobile_key
        # A followed redirect would carry the key to another address.
        self._transport = transport or no_redirect_transport

    def capture(self, report: MobileErrorReport) -> MobileErrorCaptureResult:
        """Send one report. Only the allowlisted fields leave; an invalid report is rejected unsent."""
        payload = _allowlisted(report, MobileErrorReport)
        frames = report.get("frames") or []
        if not _valid_mobile_report(payload) or not all(_valid_mobile_frame(frame) for frame in frames):
            return MobileErrorCaptureResult(outcome="rejected")
        payload["frames"] = [_allowlisted(frame, MobileErrorFrame) for frame in frames]
        payload.setdefault("eventId", uuid.uuid4().hex)
        headers = {"Content-Type": "application/json", MOBILE_ERROR_KEY_HEADER: self._mobile_key}
        url = self._base_url + "/api/v1/errors/mobile/intake"
        answer = _try_to_send(self._transport, url, payload, headers)
        if answer is None:
            result = MobileErrorCaptureResult(outcome="unavailable")
        else:
            result = _mobile_capture_result(answer)
        if _will_resend(answer, self._transport, url, payload, headers):
            result["willResend"] = True
        return result


def _allowlisted(value: Mapping[str, Any], dto: type) -> dict[str, Any]:
    return {key: value[key] for key in dto.__annotations__ if value.get(key) is not None}


def _valid_mobile_report(report: dict[str, Any]) -> bool:
    patterns = (
        ("exceptionType", _CAPTURE_TYPE, True),
        ("environment", _CAPTURE_ENVIRONMENT, True),
        ("eventId", _CAPTURE_ID, False),
        ("release", _CAPTURE_RELEASE, False),
        ("correlationId", _CAPTURE_CORRELATION, False),
        ("userKeyHash", _CAPTURE_USER_KEY_HASH, False),
    )
    return (
        report.get("platform") in MOBILE_ERROR_PLATFORMS
        and report.get("mode") in ERROR_CAPTURE_MODES
        and 1 <= len(report.get("frames", [])) <= MOBILE_ERROR_MAX_FRAMES
        and all(
            pattern.fullmatch(str(report[name])) if name in report else not required
            for name, pattern, required in patterns
        )
    )


def _valid_mobile_frame(frame: MobileErrorFrame) -> bool:
    filename = frame.get("filename", "")
    lineno = frame.get("lineno")
    colno = frame.get("colno", 0)
    return (
        0 < len(filename.encode("utf-8")) <= _MOBILE_MAX_FILENAME_BYTES
        and not _MOBILE_UNSAFE_FILENAME.search(filename)
        and isinstance(lineno, int)
        and lineno >= 1
        and isinstance(colno, int)
        and colno >= 0
        and ("function" not in frame or bool(_MOBILE_FUNCTION.fullmatch(frame["function"])))
    )


def _mobile_capture_result(result: TransportResult) -> MobileErrorCaptureResult:
    status = int(result["status"])
    if status == 429:
        headers = {str(key).lower(): str(value) for key, value in (result.get("headers") or {}).items()}
        seconds = headers.get("retry-after", "").strip()
        retry_after = int(seconds) if seconds.isdecimal() else 1
        return MobileErrorCaptureResult(outcome="limited", status=status, retryAfterSeconds=retry_after)
    if status >= 500:
        return MobileErrorCaptureResult(outcome="unavailable", status=status)
    if not 200 <= status < 300:
        return MobileErrorCaptureResult(outcome="rejected", status=status)
    accepted = MobileErrorCaptureResult(outcome="accepted", status=status)
    try:
        body = answer(status, result.get("body"), "mobile error intake")
    except ValueError:
        return accepted
    if isinstance(body, dict) and isinstance(body.get("eventId"), str):
        accepted["eventId"] = body["eventId"]
    return accepted

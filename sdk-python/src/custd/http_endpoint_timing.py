from __future__ import annotations

import time
from collections.abc import Awaitable, Callable, Iterable, Mapping
from typing import TYPE_CHECKING, Any, Literal, NotRequired, TypedDict

from .client import EventEnvelope, iso_now, prepare_event, validate_event
from .errors import ValidationError
from .transport import TransportResult

if TYPE_CHECKING:
    from .client import CustdClient

__all__ = [
    "EndpointTimingASGIMiddleware",
    "EndpointTimingWSGIMiddleware",
    "HTTP_ENDPOINT_TIMING_EVENT_TYPE_SLUG",
    "HTTP_ENDPOINT_TIMING_MAX_OCCURRED_AT_LENGTH",
    "HTTP_ENDPOINT_TIMING_MAX_ROUTE_LENGTH",
    "HTTP_ENDPOINT_TIMING_MAX_SERVICE_LENGTH",
    "HTTP_ENDPOINT_TIMING_METHODS",
    "HTTP_ENDPOINT_TIMING_SCHEMA_VERSION",
    "HTTP_ENDPOINT_TIMING_STATUS_CLASSES",
    "HttpEndpointTimingInput",
    "HttpEndpointTimingMethod",
    "HttpEndpointTimingPayload",
    "HttpEndpointTimingStatusClass",
    "create_http_endpoint_timing_event",
    "record_http_endpoint_timing",
    "sanitize_endpoint_timing_route",
    "status_class_from_code",
]


HTTP_ENDPOINT_TIMING_EVENT_TYPE_SLUG = "http-endpoint-timing"
HTTP_ENDPOINT_TIMING_SCHEMA_VERSION = "1.0.0"
HTTP_ENDPOINT_TIMING_MAX_SERVICE_LENGTH = 100
HTTP_ENDPOINT_TIMING_MAX_ROUTE_LENGTH = 256
HTTP_ENDPOINT_TIMING_MAX_OCCURRED_AT_LENGTH = 40

HttpEndpointTimingMethod = Literal["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"]
HttpEndpointTimingStatusClass = Literal["1xx", "2xx", "3xx", "4xx", "5xx", "other"]

HTTP_ENDPOINT_TIMING_METHODS: tuple[HttpEndpointTimingMethod, ...] = (
    "GET",
    "HEAD",
    "POST",
    "PUT",
    "PATCH",
    "DELETE",
    "OPTIONS",
)
HTTP_ENDPOINT_TIMING_STATUS_CLASSES: tuple[HttpEndpointTimingStatusClass, ...] = (
    "1xx",
    "2xx",
    "3xx",
    "4xx",
    "5xx",
    "other",
)

_VALID_METHODS: dict[str, HttpEndpointTimingMethod] = {method: method for method in HTTP_ENDPOINT_TIMING_METHODS}
_VALID_STATUS_CLASSES: dict[str, HttpEndpointTimingStatusClass] = {
    status_class: status_class for status_class in HTTP_ENDPOINT_TIMING_STATUS_CLASSES
}


class HttpEndpointTimingInput(TypedDict):
    # Optional: Custd uses the credential's own company, and refuses a different one.
    companySlug: NotRequired[str]
    service: str
    method: str
    route: str
    durationMs: int
    environment: NotRequired[str]
    statusCode: NotRequired[int]
    statusClass: NotRequired[str]
    dbQueries: NotRequired[int]
    dbDurationMs: NotRequired[int]
    slowestQueryMs: NotRequired[int]
    occurredAt: NotRequired[str]


class HttpEndpointTimingPayload(TypedDict):
    service: str
    method: HttpEndpointTimingMethod
    route: str
    statusClass: HttpEndpointTimingStatusClass
    durationMs: int
    dbQueries: NotRequired[int]
    dbDurationMs: NotRequired[int]
    slowestQueryMs: NotRequired[int]
    occurredAt: NotRequired[str]


def status_class_from_code(status_code: int) -> HttpEndpointTimingStatusClass:
    if 100 <= status_code <= 199:
        return "1xx"
    if 200 <= status_code <= 299:
        return "2xx"
    if 300 <= status_code <= 399:
        return "3xx"
    if 400 <= status_code <= 499:
        return "4xx"
    if 500 <= status_code <= 599:
        return "5xx"
    return "other"


def sanitize_endpoint_timing_route(route: str) -> str:
    trimmed = route.strip()
    if not trimmed:
        raise ValidationError("custd: http endpoint timing route is required")
    if "://" in trimmed:
        raise ValidationError("custd: http endpoint timing route must be a bounded route template, not a full URL")
    query_pos = trimmed.find("?")
    hash_pos = trimmed.find("#")
    cut_positions = [pos for pos in (query_pos, hash_pos) if pos >= 0]
    stripped = (trimmed[: min(cut_positions)] if cut_positions else trimmed).strip()
    if not stripped:
        raise ValidationError("custd: http endpoint timing route is empty after stripping query/fragment")
    return stripped[:HTTP_ENDPOINT_TIMING_MAX_ROUTE_LENGTH]


def _normalize_method(method: str) -> HttpEndpointTimingMethod:
    normalized = _VALID_METHODS.get(method.strip().upper())
    if normalized is None:
        raise ValidationError(f"custd: unsupported http endpoint timing method {method!r}")
    return normalized


def _normalize_status_class(status_class: str | None, status_code: int | None) -> HttpEndpointTimingStatusClass:
    if status_class is not None and status_class.strip() != "":
        normalized = _VALID_STATUS_CLASSES.get(status_class.strip())
        if normalized is None:
            raise ValidationError(f"custd: invalid http endpoint timing statusClass {status_class!r}")
        return normalized
    if status_code is None:
        raise ValidationError("custd: http endpoint timing requires statusCode or statusClass")
    if isinstance(status_code, bool) or not isinstance(status_code, int):
        raise ValidationError("custd: http endpoint timing statusCode must be an integer")
    return status_class_from_code(status_code)


def _require_non_negative_int(value: object, field: str) -> int:
    if isinstance(value, bool) or not isinstance(value, int) or value < 0:
        raise ValidationError(f"custd: http endpoint timing {field} must be a non-negative integer")
    return value


def create_http_endpoint_timing_event(input_data: Mapping[str, Any]) -> EventEnvelope:
    service = str(input_data.get("service") or "").strip()
    if not service:
        raise ValidationError("custd: http endpoint timing service is required")
    if len(service) > HTTP_ENDPOINT_TIMING_MAX_SERVICE_LENGTH:
        raise ValidationError(
            f"custd: http endpoint timing service exceeds {HTTP_ENDPOINT_TIMING_MAX_SERVICE_LENGTH} characters"
        )

    method = _normalize_method(str(input_data.get("method") or ""))
    route = sanitize_endpoint_timing_route(str(input_data.get("route") or ""))
    raw_status_class = input_data.get("statusClass")
    status_class = _normalize_status_class(
        str(raw_status_class) if raw_status_class is not None else None,
        input_data.get("statusCode"),
    )
    if "durationMs" not in input_data:
        raise ValidationError("custd: http endpoint timing durationMs is required")
    duration_ms = _require_non_negative_int(input_data["durationMs"], "durationMs")

    payload: dict[str, Any] = {
        "service": service,
        "method": method,
        "route": route,
        "statusClass": status_class,
        "durationMs": duration_ms,
    }
    for field in ("dbQueries", "dbDurationMs", "slowestQueryMs"):
        if field in input_data and input_data[field] is not None:
            payload[field] = _require_non_negative_int(input_data[field], field)

    occurred_at = str(input_data.get("occurredAt") or "").strip()
    if occurred_at:
        if len(occurred_at) > HTTP_ENDPOINT_TIMING_MAX_OCCURRED_AT_LENGTH:
            limit = HTTP_ENDPOINT_TIMING_MAX_OCCURRED_AT_LENGTH
            raise ValidationError(f"custd: http endpoint timing occurredAt exceeds {limit} characters")
        payload["occurredAt"] = occurred_at

    envelope: EventEnvelope = {
        "eventTypeSlug": HTTP_ENDPOINT_TIMING_EVENT_TYPE_SLUG,
        "schemaVersion": HTTP_ENDPOINT_TIMING_SCHEMA_VERSION,
        "timestamp": occurred_at or iso_now(),
        "context": {"device": {"type": "server"}},
        "payload": payload,
    }
    company_slug = str(input_data.get("companySlug") or "").strip()
    if company_slug:
        envelope["companySlug"] = company_slug
    environment = str(input_data.get("environment") or "").strip()
    if environment:
        envelope["environment"] = environment

    prepared = prepare_event(envelope)
    validate_event(prepared)
    return prepared


def record_http_endpoint_timing(client: CustdClient, input_data: Mapping[str, Any]) -> TransportResult | None:
    return client.track(create_http_endpoint_timing_event(input_data))


def _emit_fail_open(
    client: CustdClient,
    *,
    company_slug: str | None,
    service: str,
    environment: str | None,
    method: str,
    route: str | None,
    status_code: int,
    duration_ms: int,
    db_metrics: Mapping[str, int] | None,
    on_error: Callable[[Exception], None] | None,
) -> None:
    if not route or not route.strip():
        return
    try:
        data: dict[str, Any] = {
            "companySlug": company_slug,
            "service": service,
            "method": method,
            "route": route,
            "statusCode": status_code,
            "durationMs": max(0, duration_ms),
        }
        if environment and environment.strip():
            data["environment"] = environment.strip()
        if db_metrics is not None:
            for field in ("dbQueries", "dbDurationMs", "slowestQueryMs"):
                if field in db_metrics:
                    data[field] = db_metrics[field]
        record_http_endpoint_timing(client, data)
    except Exception as exc:  # noqa: BLE001
        if on_error is not None:
            on_error(exc)


class EndpointTimingWSGIMiddleware:
    """PEP 3333 WSGI middleware that records bounded server-side endpoint timing."""

    def __init__(
        self,
        app: Callable[[dict[str, Any], Callable[..., Any]], Iterable[bytes]],
        *,
        client: CustdClient,
        company_slug: str | None = None,
        service: str,
        environment: str | None = None,
        get_route: Callable[[Mapping[str, Any]], str | None] | None = None,
        get_db_metrics: Callable[[Mapping[str, Any]], Mapping[str, int] | None] | None = None,
        on_error: Callable[[Exception], None] | None = None,
    ) -> None:
        self.app = app
        self.client = client
        self.company_slug = company_slug
        self.service = service
        self.environment = environment
        self.get_route = get_route
        self.get_db_metrics = get_db_metrics
        self.on_error = on_error

    def __call__(self, environ: dict[str, Any], start_response: Callable[..., Any]) -> Iterable[bytes]:
        started = time.monotonic()
        captured_status = 500

        def wrapped_start_response(
            status: str,
            headers: list[tuple[str, str]],
            exc_info: Any = None,
        ) -> Any:
            nonlocal captured_status
            try:
                captured_status = int(status.split(" ", 1)[0])
            except (ValueError, IndexError):
                captured_status = 0
            return start_response(status, headers, exc_info)

        try:
            return self.app(environ, wrapped_start_response)
        finally:
            duration_ms = int(round((time.monotonic() - started) * 1000))
            route = self.get_route(environ) if self.get_route is not None else environ.get("CUSTD_ROUTE_TEMPLATE")
            db_metrics = self.get_db_metrics(environ) if self.get_db_metrics is not None else None
            _emit_fail_open(
                self.client,
                company_slug=self.company_slug,
                service=self.service,
                environment=self.environment,
                method=str(environ.get("REQUEST_METHOD") or ""),
                route=route if isinstance(route, str) else None,
                status_code=captured_status,
                duration_ms=duration_ms,
                db_metrics=db_metrics,
                on_error=self.on_error,
            )


class EndpointTimingASGIMiddleware:
    """ASGI 3.0 middleware that records bounded server-side endpoint timing."""

    def __init__(
        self,
        app: Callable[
            [dict[str, Any], Callable[[], Awaitable[dict[str, Any]]], Callable[[dict[str, Any]], Awaitable[None]]],
            Awaitable[None],
        ],
        *,
        client: CustdClient,
        company_slug: str | None = None,
        service: str,
        environment: str | None = None,
        get_route: Callable[[Mapping[str, Any]], str | None] | None = None,
        get_db_metrics: Callable[[Mapping[str, Any]], Mapping[str, int] | None] | None = None,
        on_error: Callable[[Exception], None] | None = None,
    ) -> None:
        self.app = app
        self.client = client
        self.company_slug = company_slug
        self.service = service
        self.environment = environment
        self.get_route = get_route
        self.get_db_metrics = get_db_metrics
        self.on_error = on_error

    async def __call__(
        self,
        scope: dict[str, Any],
        receive: Callable[[], Awaitable[dict[str, Any]]],
        send: Callable[[dict[str, Any]], Awaitable[None]],
    ) -> None:
        if scope.get("type") != "http":
            await self.app(scope, receive, send)
            return

        started = time.monotonic()
        captured_status = 500

        async def wrapped_send(message: dict[str, Any]) -> None:
            nonlocal captured_status
            if message.get("type") == "http.response.start" and isinstance(message.get("status"), int):
                captured_status = int(message["status"])
            await send(message)

        try:
            await self.app(scope, receive, wrapped_send)
        finally:
            duration_ms = int(round((time.monotonic() - started) * 1000))
            route: str | None
            if self.get_route is not None:
                route = self.get_route(scope)
            else:
                scope_route = scope.get("route")
                route_path = getattr(scope_route, "path", None)
                route = route_path if isinstance(route_path, str) else None
            db_metrics = self.get_db_metrics(scope) if self.get_db_metrics is not None else None
            _emit_fail_open(
                self.client,
                company_slug=self.company_slug,
                service=self.service,
                environment=self.environment,
                method=str(scope.get("method") or ""),
                route=route,
                status_code=captured_status,
                duration_ms=duration_ms,
                db_metrics=db_metrics,
                on_error=self.on_error,
            )

from __future__ import annotations

import json
import re
from collections.abc import Mapping
from datetime import date, timedelta
from typing import Any, Literal, NotRequired, TypedDict, cast

from ._wire import decode, query_string
from .analytics_reads import AnalyticsActiveNow, AnalyticsDashboardSummary, AnalyticsTelemetryEventCount
from .client import AdminTransport, CustdClient, RequestError, problem_request_error, quote_path
from .telemetry_queries import (
    TelemetryDependenciesResponse,
    TelemetryIncidentContext,
    TelemetryIncidentRequest,
    TelemetryLogContextRequest,
    TelemetryLogFilter,
    TelemetryLogSearchResponse,
    TelemetryRuntimeHealthResponse,
    TelemetrySavedQuery,
    TelemetrySavedQueryListResponse,
    TelemetryTraceFilter,
    TelemetryTraceResponse,
    TelemetryTraceSearchResponse,
)

AnalyticsQuerySource = Literal["auto", "postgres", "duckdb", "rollup", "materialized"]


ANALYTICS_QUERY_PATH = "/analytics/query"
ANALYTICS_QUERY_RANGE_PATH = "/analytics/query-range"

# MaxAnalyticsLabelFilters is the most label filters the service accepts on one query.
MAX_ANALYTICS_LABEL_FILTERS = 4

# ANALYTICS_MAX_RANGE_DAYS is the longest inclusive range the service accepts. A longer
# request is rejected locally rather than spending a round trip on a 400.
ANALYTICS_MAX_RANGE_DAYS = 120

# ANALYTICS_RANGE_GROUP_BY is the only bucket granularity the service supports today.
ANALYTICS_RANGE_GROUP_BY = "day"

ANALYTICS_QUERY_SOURCES = ("auto", "postgres", "duckdb", "rollup", "materialized")

# ANALYTICS_RANGE_QUERY_SOURCES is the range query's named source contract. The
# range API accepts only omitted/empty, auto, or duckdb; the single-day query's
# retired postgres, rollup, and materialized sources are not part of it. An empty
# source is accepted as the default and normalized to an omitted wire field.
AnalyticsRangeQuerySource = Literal["auto", "duckdb"]
ANALYTICS_RANGE_QUERY_SOURCES: tuple[AnalyticsRangeQuerySource, ...] = ("auto", "duckdb")


class AnalyticsLabelFilter(TypedDict):
    """One exact tenant-vocabulary key/value filter."""

    key: str
    value: str


class AnalyticsEventQueryRequest(TypedDict):
    """The public query body.

    The service also accepts an internal ``anonymousId`` exact-subject predicate and a
    ``countOnly`` flag, but both are absent from its public JSON contract. They are
    therefore not representable here, which keeps them off the wire by construction.
    """

    # date is the UTC day to query, formatted YYYY-MM-DD. The service requires it.
    date: str
    eventType: NotRequired[str]
    limit: NotRequired[int]
    source: NotRequired[AnalyticsQuerySource]
    labelFilters: NotRequired[list[AnalyticsLabelFilter]]
    # Promoted log-dimension equality filters. An empty value is omitted so an
    # unset filter never narrows the query.
    severity: NotRequired[str]
    service: NotRequired[str]
    subClient: NotRequired[str]
    resource: NotRequired[str]


class AnalyticsEventSourceSummary(TypedDict, total=False):
    """One source's contribution to a query.

    ``complete`` and ``fresh`` are the server's own assessment of whether that source
    answered the whole request and whether its data sat inside the freshness window. They
    are the authority for how far a result may be trusted; the SDK must not substitute its
    own heuristic.
    """

    name: AnalyticsQuerySource
    count: int
    parquetUriCount: int
    complete: bool
    fresh: bool
    queryDurationMs: int
    freshnessLagMs: int
    message: str


class AnalyticsEventTiming(TypedDict, total=False):
    """Server-measured lag and coverage for a query."""

    eventLagP50Ms: int
    eventLagP95Ms: int
    eventLagMaxMs: int
    queryDurationMs: int
    oldestEventTimestamp: str
    newestEventTimestamp: str
    snapshotAgeMs: int


class AnalyticsEventQueryResponse(TypedDict):
    """The query result, surfaced verbatim.

    ``results`` entries are column bags taken from the underlying parquet schema rather
    than a fixed shape, so each row is surfaced as a plain mapping and new columns appear
    without an SDK change.
    """

    results: list[dict[str, Any]]
    count: int
    sources: list[AnalyticsEventSourceSummary]
    timing: AnalyticsEventTiming


# The range request carries a wire field named ``from``, which is a Python keyword, so the
# TypedDict is declared functionally to keep the wire name rather than an aliased key.
AnalyticsEventRangeQueryRequest = TypedDict(
    "AnalyticsEventRangeQueryRequest",
    {
        "from": str,
        "to": str,
        "eventType": NotRequired[str],
        "limit": NotRequired[int],
        "source": NotRequired[AnalyticsRangeQuerySource],
        "groupBy": NotRequired[str],
        "labelFilters": NotRequired[list[AnalyticsLabelFilter]],
        "severity": NotRequired[str],
        "service": NotRequired[str],
        "subClient": NotRequired[str],
        "resource": NotRequired[str],
    },
)


class AnalyticsEventRangeBucket(TypedDict, total=False):
    """One day's coverage inside a range query.

    ``complete`` is the server's own assessment of whether that day's source answered the
    whole request, so it is surfaced unchanged; the SDK must not substitute its own
    heuristic.
    """

    date: str
    count: int
    source: AnalyticsQuerySource
    complete: bool
    queryDurationMs: int
    parquetUriCount: int
    message: str


class AnalyticsEventRangeQueryResponse(TypedDict):
    """The range query result, surfaced verbatim."""

    rows: list[dict[str, Any]]
    count: int
    buckets: list[AnalyticsEventRangeBucket]
    sources: list[AnalyticsEventSourceSummary]
    timing: AnalyticsEventTiming


class AnalyticsEventClient:
    """Query this tenant's own events.

    The endpoint reads a tenant's own ingested events, including payloads, behind the
    dedicated ``events.read`` scope. Effective-tenant authority is enforced server-side,
    so the caller never supplies a tenant slug.
    """

    def __init__(self, client: CustdClient, transport: AdminTransport) -> None:
        self._client = client
        self._transport = transport

    def query(self, request: AnalyticsEventQueryRequest) -> AnalyticsEventQueryResponse:
        payload = _public_query_payload(request)
        return cast(AnalyticsEventQueryResponse, self._request("POST", ANALYTICS_QUERY_PATH, payload))

    def query_range(self, request: AnalyticsEventRangeQueryRequest) -> AnalyticsEventRangeQueryResponse:
        """Query this tenant's own events across an inclusive date range."""
        payload = _public_range_query_payload(request)
        return _validate_range_response(self._request("POST", ANALYTICS_QUERY_RANGE_PATH, payload))

    def active_now(self, site_uuid: str) -> AnalyticsActiveNow:
        """Count the sessions active on one site now; a 503 means realtime counts are unavailable."""
        if not site_uuid.strip():
            raise ValueError("custd: active-now requires a site")
        path = "/analytics/active-now" + query_string({"site": site_uuid})
        return decode(AnalyticsActiveNow, self._request("GET", path))

    def dashboard_summary(self) -> AnalyticsDashboardSummary:
        """Return the tenant's stored-event overview."""
        return decode(AnalyticsDashboardSummary, self._request("GET", "/analytics/dashboard-summary"))

    def telemetry_event_count(self, date: str, *, event_type: str | None = None) -> AnalyticsTelemetryEventCount:
        """Count the tenant's events on one UTC date (YYYY-MM-DD), optionally of one event type."""
        if not date.strip():
            raise ValueError("custd: event count requires a date")
        path = "/telemetry/event-count" + query_string({"date": date, "eventType": event_type})
        return decode(AnalyticsTelemetryEventCount, self._request("GET", path))

    def get_telemetry_trace(self, trace_id: str) -> TelemetryTraceResponse:
        """Return one trace's spans by its 32-hex W3C trace ID."""
        if not trace_id.strip():
            raise ValueError("custd: telemetry trace requires a trace ID")
        return decode(TelemetryTraceResponse, self._request("GET", "/telemetry/traces/" + quote_path(trace_id)))

    def search_telemetry_traces(self, request: TelemetryTraceFilter) -> TelemetryTraceSearchResponse:
        """Search trace summaries; pass the answer's ``cursor`` as the next ``Cursor`` while ``hasMore``."""
        return decode(TelemetryTraceSearchResponse, self._request("POST", "/telemetry/traces/search", dict(request)))

    def search_telemetry_logs(self, request: TelemetryLogFilter) -> TelemetryLogSearchResponse:
        """Search logs, newest first; pass the answer's ``cursor`` as the next ``Cursor`` while ``hasMore``."""
        return decode(TelemetryLogSearchResponse, self._request("POST", "/telemetry/logs/search", dict(request)))

    def get_telemetry_log_context(self, request: TelemetryLogContextRequest) -> TelemetryLogSearchResponse:
        """Return the logs around one moment."""
        # The service reads Window as whole nanoseconds.
        payload = {**request, "Window": request["Window"] // timedelta(microseconds=1) * 1000}
        return decode(TelemetryLogSearchResponse, self._request("POST", "/telemetry/logs/context", payload))

    def get_telemetry_dependencies(
        self, *, from_time: str | None = None, to_time: str | None = None
    ) -> TelemetryDependenciesResponse:
        """List which services call which between two RFC 3339 times; the default is the last 24 hours."""
        path = "/telemetry/dependencies" + query_string({"from": from_time, "to": to_time})
        return decode(TelemetryDependenciesResponse, self._request("GET", path))

    def get_telemetry_runtime_health(
        self, *, service: str | None = None, route: str | None = None, window_hours: int | None = None
    ) -> TelemetryRuntimeHealthResponse:
        """Return a service or route's error rate, latency and coverage; the default window is 24 hours."""
        query = query_string({"service": service, "route": route, "windowHours": window_hours})
        return decode(TelemetryRuntimeHealthResponse, self._request("GET", "/telemetry/health" + query))

    def get_telemetry_incident_context(self, request: TelemetryIncidentRequest) -> TelemetryIncidentContext:
        """Collect the trace, logs, health and dependencies around one incident."""
        return decode(TelemetryIncidentContext, self._request("POST", "/telemetry/incidents", dict(request)))

    def list_telemetry_saved_queries(self) -> TelemetrySavedQueryListResponse:
        return decode(TelemetrySavedQueryListResponse, self._request("GET", "/telemetry/saved-queries"))

    def upsert_telemetry_saved_query(self, request: TelemetrySavedQuery) -> TelemetrySavedQuery:
        """Save a query, or replace the one ``queryUuid`` names."""
        return decode(TelemetrySavedQuery, self._request("POST", "/telemetry/saved-queries", dict(request)))

    def delete_telemetry_saved_query(self, query_uuid: str) -> None:
        self._request("DELETE", "/telemetry/saved-queries/" + quote_path(query_uuid))

    def _request(self, method: str, path: str, payload: dict[str, Any] | None = None) -> dict[str, Any]:
        try:
            result = self._transport(
                method,
                self._client.base_url + "/api/v1" + path,
                payload,
                self._client._headers(),
                self._client.timeout,
            )
        except RequestError:
            raise
        except Exception as error:
            raise RequestError(
                "custd: analytics transport unavailable",
                code="transport_unavailable",
                retryability="bounded",
            ) from error

        status = int(result["status"])
        body = result.get("body")
        if status >= 400:
            raise problem_request_error(status, body, "analytics")
        if status == 204 or body in (None, ""):
            return {}
        if isinstance(body, str):
            decoded = json.loads(body)
            if not isinstance(decoded, dict):
                raise ValueError("custd: analytics response must be an object")
            return decoded
        if isinstance(body, dict):
            return body
        raise ValueError("custd: analytics response must be an object")


def _public_query_payload(request: AnalyticsEventQueryRequest) -> dict[str, Any]:
    """Serialise only the documented public fields.

    Rebuilding the body from named keys, rather than forwarding the caller's mapping,
    means an internal field the service would ignore or honour cannot be smuggled onto
    the wire by a caller passing extra properties.
    """
    date = request.get("date")
    if not isinstance(date, str) or date == "":
        raise ValueError("custd: analytics query requires a date (YYYY-MM-DD)")

    filters = request.get("labelFilters") or []
    if len(filters) > MAX_ANALYTICS_LABEL_FILTERS:
        raise ValueError(
            f"custd: analytics query accepts at most {MAX_ANALYTICS_LABEL_FILTERS} label filters, "
            f"received {len(filters)}"
        )

    payload: dict[str, Any] = {"date": date}
    if request.get("eventType") is not None:
        payload["eventType"] = request["eventType"]
    if request.get("limit") is not None:
        payload["limit"] = request["limit"]
    source = request.get("source")
    if source is not None:
        if source not in ANALYTICS_QUERY_SOURCES:
            raise ValueError(f"custd: analytics source must be one of {', '.join(ANALYTICS_QUERY_SOURCES)}")
        payload["source"] = source
    if filters:
        payload["labelFilters"] = filters
    _append_log_dimension_filters(payload, request)
    return payload


def _append_log_dimension_filters(payload: dict[str, Any], request: Mapping[str, Any]) -> None:
    """Copy the promoted log-dimension filters onto the body.

    Each field is an exact equality match against the matching typed column. An
    unset or empty value is omitted so it never narrows the query; this is shared
    by the day and range payloads, which carry the same filter set.
    """
    for key in ("severity", "service", "subClient", "resource"):
        value = request.get(key)
        if value:
            payload[key] = value


def _public_range_query_payload(request: AnalyticsEventRangeQueryRequest) -> dict[str, Any]:
    """Serialise only the documented public range fields.

    As with the single-day payload, rebuilding the body from named keys keeps the internal
    ``anonymousId`` predicate and ``countOnly`` flag off the wire by construction.
    """
    from_value = request.get("from")
    to_value = request.get("to")
    if not isinstance(from_value, str) or not isinstance(to_value, str) or from_value == "" or to_value == "":
        raise ValueError("custd: analytics range query requires from and to (YYYY-MM-DD)")

    start_day = _parse_utc_day(from_value, "from")
    end_day = _parse_utc_day(to_value, "to")
    if end_day < start_day:
        raise ValueError("custd: analytics range query to must not be before from")
    days = (end_day - start_day).days + 1
    if days > ANALYTICS_MAX_RANGE_DAYS:
        raise ValueError(f"custd: analytics range query spans {days} days, the maximum is {ANALYTICS_MAX_RANGE_DAYS}")

    group_by = request.get("groupBy")
    if group_by is not None and group_by != ANALYTICS_RANGE_GROUP_BY:
        raise ValueError(f"custd: analytics range query groupBy must be {ANALYTICS_RANGE_GROUP_BY!r}")

    filters = request.get("labelFilters") or []
    if len(filters) > MAX_ANALYTICS_LABEL_FILTERS:
        raise ValueError(
            f"custd: analytics range query accepts at most {MAX_ANALYTICS_LABEL_FILTERS} label filters, "
            f"received {len(filters)}"
        )

    payload: dict[str, Any] = {"from": from_value, "to": to_value}
    if request.get("eventType") is not None:
        payload["eventType"] = request["eventType"]
    if request.get("limit") is not None:
        payload["limit"] = request["limit"]
    source = request.get("source")
    if source:
        if source not in ANALYTICS_RANGE_QUERY_SOURCES:
            raise ValueError(
                f"custd: analytics range query source must be one of {', '.join(ANALYTICS_RANGE_QUERY_SOURCES)}"
            )
        payload["source"] = source
    if group_by is not None:
        payload["groupBy"] = group_by
    if filters:
        payload["labelFilters"] = filters
    _append_log_dimension_filters(payload, request)
    return payload


def _validate_range_response(value: object) -> AnalyticsEventRangeQueryResponse:
    """Validate the named range response DTO.

    The service always emits every required field, so a malformed success body
    (empty, partial, or a wrongly shaped collection) fails here instead of
    surfacing as a zero-valued result. ``parquetUriCount``, ``message``, and the
    two event timestamps are the documented optional wire fields.
    """
    if not isinstance(value, Mapping):
        raise ValueError("custd: analytics range response must be a JSON object")
    payload = cast(dict[str, Any], value)
    for index, row in enumerate(_require_range_objects(payload, "rows")):
        # A row is an open column bag, but `payload` is a declared object field,
        # so a present null or list fails rather than passing through.
        _validate_optional_range_object(row, "payload", f"rows[{index}]")
    _require_range_integer(payload, "count")
    for index, bucket in enumerate(_require_range_objects(payload, "buckets")):
        context = f"buckets[{index}]"
        _require_range_string(bucket, "date", context)
        _require_range_integer(bucket, "count", context)
        _require_range_string(bucket, "source", context)
        _require_range_boolean(bucket, "complete", context)
        _require_range_integer(bucket, "queryDurationMs", context)
        _validate_optional_range_integer(bucket, "parquetUriCount", context)
        _validate_optional_range_string(bucket, "message", context)
    for index, source in enumerate(_require_range_objects(payload, "sources")):
        context = f"sources[{index}]"
        _require_range_string(source, "name", context)
        _require_range_integer(source, "count", context)
        _require_range_boolean(source, "complete", context)
        _require_range_boolean(source, "fresh", context)
        _require_range_integer(source, "queryDurationMs", context)
        _require_range_integer(source, "freshnessLagMs", context)
        _validate_optional_range_integer(source, "parquetUriCount", context)
        _validate_optional_range_string(source, "message", context)
    timing = _require_range(payload, "timing", "")
    if not isinstance(timing, Mapping):
        raise ValueError("custd: analytics range response field timing must be an object")
    for key in ("eventLagP50Ms", "eventLagP95Ms", "eventLagMaxMs", "queryDurationMs", "snapshotAgeMs"):
        _require_range_integer(timing, key, "timing")
    _validate_optional_range_string(timing, "oldestEventTimestamp", "timing")
    _validate_optional_range_string(timing, "newestEventTimestamp", "timing")
    return cast(AnalyticsEventRangeQueryResponse, payload)


def _require_range(payload: Mapping[str, Any], key: str, context: str) -> Any:
    if key not in payload or payload[key] is None:
        raise ValueError(f"custd: analytics range response {context} field {key} is required")
    return payload[key]


def _require_range_string(payload: Mapping[str, Any], key: str, context: str = "") -> str:
    value = _require_range(payload, key, context)
    if not isinstance(value, str):
        raise ValueError(f"custd: analytics range response {context} field {key} must be a string")
    return value


def _require_range_integer(payload: Mapping[str, Any], key: str, context: str = "") -> int:
    value = _require_range(payload, key, context)
    if isinstance(value, bool) or not isinstance(value, int):
        raise ValueError(f"custd: analytics range response {context} field {key} must be an integer")
    return value


def _require_range_boolean(payload: Mapping[str, Any], key: str, context: str = "") -> bool:
    value = _require_range(payload, key, context)
    if not isinstance(value, bool):
        raise ValueError(f"custd: analytics range response {context} field {key} must be a boolean")
    return value


def _require_range_objects(payload: dict[str, Any], key: str) -> list[Mapping[str, Any]]:
    # The server encodes an empty list as JSON null; it decodes as empty.
    if key in payload and payload[key] is None:
        payload[key] = []
    value = _require_range(payload, key, "")
    if not isinstance(value, list):
        raise ValueError(f"custd: analytics range response field {key} must be a list")
    objects: list[Mapping[str, Any]] = []
    for item in value:
        if not isinstance(item, Mapping):
            raise ValueError(f"custd: analytics range response field {key} must contain objects")
        objects.append(item)
    return objects


def _validate_optional_range_string(payload: Mapping[str, Any], key: str, context: str) -> None:
    """A present optional string must be a string; only absence may skip it."""
    if key not in payload:
        return
    if not isinstance(payload[key], str):
        raise ValueError(f"custd: analytics range response {context} field {key} must be a string")


def _validate_optional_range_integer(payload: Mapping[str, Any], key: str, context: str) -> None:
    """A present optional integer must be an integer; only absence may skip it."""
    if key not in payload:
        return
    value = payload[key]
    if isinstance(value, bool) or not isinstance(value, int):
        raise ValueError(f"custd: analytics range response {context} field {key} must be an integer")


def _validate_optional_range_object(payload: Mapping[str, Any], key: str, context: str) -> None:
    """A present optional object field must be a mapping; only absence may skip it."""
    if key not in payload:
        return
    if not isinstance(payload[key], Mapping):
        raise ValueError(f"custd: analytics range response {context} field {key} must be an object")


def _parse_utc_day(value: str, field: str) -> date:
    if re.fullmatch(r"\d{4}-\d{2}-\d{2}", value) is None:
        raise ValueError(f"custd: analytics range query {field} must be YYYY-MM-DD")
    try:
        return date.fromisoformat(value)
    except ValueError as error:
        raise ValueError(f"custd: analytics range query {field} must be YYYY-MM-DD") from error

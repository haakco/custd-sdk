"""The checks the generated calls run on what is sent and what comes back.

A check on a query or a body takes what would be sent and returns what to send. A check on an answer takes the
decoded answer and returns it.
"""

from __future__ import annotations

import re
from collections.abc import Mapping
from datetime import UTC, date, datetime, timedelta
from typing import TYPE_CHECKING, Any, TypeVar

from ._wire import QueryValue, known, strict
from .errors import RequestError

if TYPE_CHECKING:
    from .admin_audit_calls import AuditEvent, AuditListResponse
    from .admin_data_scopes import DataScopeGrant
    from .admin_timeplans import TimePlanAnnotationSchema, TimePlanDefinition, TimePlanThresholdCue
    from .analytics_events import (
        AnalyticsEventQueryRequest,
        AnalyticsEventRangeQueryRequest,
        AnalyticsEventRangeQueryResponse,
    )
    from .measurement_admin_calls import MeasurementObservationBulkRequest, MeasurementObservationBulkResponse
    from .reporting_calls import SubjectInsightRequest, SubjectInsightResponse
    from .shared_types import RenderedWidgetData

T = TypeVar("T")

MAX_ANALYTICS_LABEL_FILTERS = 4
MAX_ANALYTICS_RANGE_DAYS = 120
MAX_IDEMPOTENCY_KEYS = 500
# The most rows the usage endpoint returns in one request.
USAGE_MAX_LIMIT = 5000
MAX_PARSER_FRAMING_RECORD_BYTES = 1 << 20
MAX_PARSER_FRAMING_LINES = 256

_DATA_SCOPE_CODE = re.compile(r"[A-Za-z0-9][A-Za-z0-9._:-]{0,127}")
_RFC3339 = re.compile(r"\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})")
_PARSER_FRAMING_TYPES = ("none", "docker-json", "k8s-cri", "php-multiline")
_UNSAFE_TRUST_KEYS = frozenset(
    ("rawpayload", "sql", "token", "secret", "stack", "email", "ipaddress", "hostname", "orderid", "carttoken")
)


def instant(value: object, field: str) -> datetime:
    """Read an RFC 3339 timestamp that names its offset."""
    if isinstance(value, str) and _RFC3339.fullmatch(value):
        try:
            return datetime.fromisoformat(value.replace("Z", "+00:00"))
        except ValueError:
            pass  # An impossible date, such as 30 February.
    raise ValueError(f"custd: {field} must be an RFC 3339 timestamp")


def is_uuid(value: object) -> bool:
    return (
        isinstance(value, str)
        and re.fullmatch(r"[0-9a-fA-F]{8}(-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}", value) is not None
    )


def no_blank_text(body: T) -> T:
    """Refuse a body with a blank text, which would name nothing to remove or restore."""
    values: Any = body
    for name, value in values.items():
        if isinstance(value, str) and not value.strip():
            raise ValueError(f"custd: {name} must not be blank")
    return body


def key_overlap(request: T) -> T:
    """Refuse an overlap of a rotated mobile key outside 0 to 168 hours."""
    sent: Any = request
    if not 0 <= sent.get("overlapHours", 0) <= 168:
        raise ValueError("custd: overlapHours must be 0 to 168")
    return request


# Data scopes


def valid_data_scope_code(value: str) -> bool:
    """Report whether value is a valid immutable external scope/resource code."""
    return _DATA_SCOPE_CODE.fullmatch(value) is not None


def new_data_scope(body: T) -> T:
    """Refuse a scope or resource without a valid code and name."""
    values: Any = body
    if not valid_data_scope_code(values["code"]):
        raise ValueError("custd: a data scope code must be 1 to 128 letters, digits or . _ : -")
    _data_scope_name(values["name"])
    return body


def data_scope_change(body: T) -> T:
    """Refuse a change that changes nothing, or to a status the service does not have."""
    values: Any = body
    if "name" not in values and "status" not in values:
        raise ValueError("custd: a data scope update requires a name or a status")
    if "name" in values:
        _data_scope_name(values["name"])
    if values.get("status", "active") not in ("active", "disabled"):
        raise ValueError("custd: a data scope status must be active or disabled")
    return body


def _data_scope_name(value: str) -> None:
    if not 1 <= len(value.strip()) <= 100:
        raise ValueError("custd: a data scope name must be 1 to 100 characters")


def data_scope_grant(grant: DataScopeGrant) -> DataScopeGrant:
    """Refuse a grant whose principal, target or action does not fit together."""
    principal, target = grant["principal"], grant["target"]
    client_id, user = principal.get("clientId", ""), principal.get("userUuid", "")
    given = {"human": (bool(user), bool(client_id)), "machine": (bool(client_id), bool(user))}
    if given.get(principal["kind"]) != (True, False):
        raise ValueError("custd: a human principal takes only a userUuid and a machine principal only a clientId")
    if user and not is_uuid(user):
        raise ValueError("custd: a userUuid must be a UUID")
    if len(client_id.encode()) > 255 or client_id != client_id.strip():
        raise ValueError("custd: a clientId must be at most 255 bytes without surrounding spaces")
    named = [key for key in ("scopeUuid", "resourceUuid") if target.get(key)]
    needed = {"parent": [], "sub_client": ["scopeUuid"], "resource": ["scopeUuid", "resourceUuid"]}
    if needed.get(target["kind"]) != named:
        raise ValueError("custd: a parent target names nothing, a sub_client its scope, a resource both UUIDs")
    if grant["action"] not in ("read", "write"):
        raise ValueError("custd: a data scope action must be read or write")
    return grant


# Parsers


def parser_framing(request: T) -> T:
    """Refuse a framing type or bound the service does not have. Zero is the default bound."""
    sent: Any = request
    framing = sent.get("parser", sent).get("framing")
    if framing is None:
        return request
    if framing["type"] not in _PARSER_FRAMING_TYPES:
        raise ValueError(f"custd: a parser framing type must be one of {', '.join(_PARSER_FRAMING_TYPES)}")
    for key, most in (("maxRecordBytes", MAX_PARSER_FRAMING_RECORD_BYTES), ("maxLines", MAX_PARSER_FRAMING_LINES)):
        if not 0 <= framing.get(key, 0) <= most:
            raise ValueError(f"custd: parser framing {key} must be 0 to {most}")
    return request


# Event and usage queries


def event_query(request: AnalyticsEventQueryRequest) -> Mapping[str, object]:
    """Send only the described filters that hold a value, and refuse a query the service would refuse."""
    from .analytics_events import AnalyticsEventQueryRequest

    if not request.get("date"):
        raise ValueError("custd: an event query requires a date (YYYY-MM-DD)")
    return _event_filters(known(AnalyticsEventQueryRequest, request))


def event_range_query(request: AnalyticsEventRangeQueryRequest) -> Mapping[str, object]:
    """The same for a range of days."""
    from .analytics_events import AnalyticsEventRangeQueryRequest

    first, last = _day(request.get("from"), "from"), _day(request.get("to"), "to")
    if not 0 <= (last - first).days < MAX_ANALYTICS_RANGE_DAYS:
        raise ValueError(f"custd: an event range must be 1 to {MAX_ANALYTICS_RANGE_DAYS} days")
    if request.get("groupBy", "day") != "day":
        raise ValueError("custd: an event range query groups by day")
    return _event_filters(known(AnalyticsEventRangeQueryRequest, request))


def event_rows(response: AnalyticsEventRangeQueryResponse) -> AnalyticsEventRangeQueryResponse:
    """Refuse an event whose payload is not an object."""
    if not all(isinstance(row.get("payload", {}), Mapping) for row in response["rows"]):
        raise ValueError("custd: an event payload must be a JSON object")
    return response


def _event_filters(query: Mapping[str, Any]) -> Mapping[str, object]:
    if len(query.get("labelFilters") or []) > MAX_ANALYTICS_LABEL_FILTERS:
        raise ValueError(f"custd: an event query takes at most {MAX_ANALYTICS_LABEL_FILTERS} label filters")
    if query.get("source") not in (None, "", "auto", "duckdb"):
        raise ValueError("custd: an event query source must be auto or duckdb")
    return {key: value for key, value in query.items() if value not in (None, "", [])}


def _day(value: object, field: str) -> date:
    if isinstance(value, str) and re.fullmatch(r"\d{4}-\d{2}-\d{2}", value):
        try:
            return date.fromisoformat(value)
        except ValueError:
            pass  # An impossible date.
    raise ValueError(f"custd: an event range query requires {field} as YYYY-MM-DD")


def usage_window(query: Mapping[str, QueryValue]) -> Mapping[str, QueryValue]:
    """Refuse a usage window or limit the service would refuse."""
    limit = query.get("limit")
    if isinstance(limit, int) and not 1 <= limit <= USAGE_MAX_LIMIT:
        raise ValueError(f"custd: usage limit must be 1 to {USAGE_MAX_LIMIT}")
    start, end = (instant(query[key], f"usage {key}") if query.get(key) else None for key in ("start", "end"))
    if start and end and start >= end:
        raise ValueError("custd: usage start must be before end")
    return query


def positive_limit(query: Mapping[str, QueryValue]) -> Mapping[str, QueryValue]:
    """Refuse a page of no rows."""
    limit = query.get("limit")
    if isinstance(limit, int) and limit < 1:
        raise ValueError("custd: limit must be positive")
    return query


def log_context(request: T) -> Mapping[str, object]:
    """Send the window as the whole nanoseconds the service reads."""
    sent: Any = request
    return {**sent, "window": sent["window"] // timedelta(microseconds=1) * 1000}


# Reporting


def subject_insight_request(request: SubjectInsightRequest) -> SubjectInsightRequest:
    """Refuse an insight request without a template, a subject and one bounded range."""
    sent: Mapping[str, Any] = request
    if sent.keys() - {"template", "subject", "from", "to", "rangeDays"}:
        raise ValueError("custd: subject insight request contains unsupported fields")
    if not re.fullmatch(r"[a-z][a-z0-9_]{0,127}", sent.get("template", "")):
        raise ValueError("custd: subject insight template is required")
    if not 1 <= len(sent.get("subject", "").strip()) <= 512:
        raise ValueError("custd: subject insight subject is required")
    if ("rangeDays" in sent) == ("from" in sent) or ("from" in sent) != ("to" in sent):
        raise ValueError("custd: subject insight requires rangeDays or both from and to")
    if "rangeDays" in sent:
        length = timedelta(days=sent["rangeDays"]) if type(sent["rangeDays"]) is int else timedelta()
    else:
        length = instant(sent["to"], "subject insight to") - instant(sent["from"], "subject insight from")
    if not timedelta() < length <= timedelta(days=366):
        raise ValueError("custd: subject insight range must be positive and at most 366 days")
    return request


def subject_insight(response: SubjectInsightResponse) -> SubjectInsightResponse:
    """Refuse a malformed or unsafe widget, and return nothing but the widget."""
    return {"data": rendered_widget(response["data"])}


def rendered_widget(widget: RenderedWidgetData) -> RenderedWidgetData:
    """Refuse a widget that is malformed or whose trust notes carry private data."""
    from .shared_types import RenderedWidgetData

    if _has_unsafe_key(widget.get("trust")):
        raise ValueError("custd: unsafe reporting trust diagnostics")
    return strict(RenderedWidgetData, widget, "rendered widget")


def _has_unsafe_key(value: object) -> bool:
    if isinstance(value, list):
        return any(map(_has_unsafe_key, value))
    if not isinstance(value, Mapping):
        return False
    return any(str(key).lower() in _UNSAFE_TRUST_KEYS or _has_unsafe_key(child) for key, child in value.items())


# Audit


def audit_event(event: AuditEvent) -> AuditEvent:
    """Refuse an audit event that its UUID does not identify."""
    if not is_uuid(event.get("eventId")):
        raise ValueError("custd: audit event response eventId must be a UUID")
    return event


def audit_events(response: AuditListResponse) -> AuditListResponse:
    """The same for each event of a list."""
    for event in response["events"]:
        audit_event(event)
    return response


# Site domains


def search_pool_setting(body: Mapping[str, object]) -> Mapping[str, object]:
    """Refuse to join the shared search pool without the terms version the caller accepts."""
    if not body["joined"]:
        return {"joined": False}
    if not str(body.get("termsVersion", "")).strip():
        raise ValueError("custd: joining the shared search pool requires the terms version the caller accepts")
    return body


def access_log_hour(body: Mapping[str, object]) -> Mapping[str, object]:
    """Write a datetime as the UTC text the service reads."""
    hour = body["hourStart"]
    if not isinstance(hour, datetime):
        return body
    if hour.tzinfo is None:
        raise ValueError("custd: hour_start must be a timezone-aware datetime")
    return {"hourStart": hour.astimezone(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")}


# Files, measurement and storefronts


def idempotency_keys(body: Mapping[str, Any]) -> Mapping[str, Any]:
    """Refuse more keys than one lookup takes."""
    if len(body["keys"]) > MAX_IDEMPOTENCY_KEYS:
        raise ValueError(f"custd: lookup_idempotency_keys accepts at most {MAX_IDEMPOTENCY_KEYS} keys per call")
    return body


def measurement_results(
    response: MeasurementObservationBulkResponse, request: MeasurementObservationBulkRequest
) -> MeasurementObservationBulkResponse:
    """Refuse an answer that does not hold one result for each observation sent."""
    return imported_rows(response, len(request.get("rows", [])))


def imported_rows(response: MeasurementObservationBulkResponse, rows: int) -> MeasurementObservationBulkResponse:
    """Refuse an answer that does not hold one result for each row, with the UUID of each stored one."""
    results = response["results"]
    if len(results) != rows:
        raise RequestError(f"custd: measurement result count {len(results)} does not match submitted row count {rows}")
    for index, result in enumerate(results):
        if result["success"] and not result.get("observationUuid"):
            raise RequestError(f"custd: measurement result {index} missing observationUuid")
    return response


def storefront_money(response: T) -> T:
    """Refuse an answer with an amount that is not a whole number of minor units in a currency."""
    _check_money(response)
    return response


def _check_money(value: object) -> None:
    if isinstance(value, list):
        for child in value:
            _check_money(child)
    elif isinstance(value, Mapping):
        if "amountMinor" in value:
            amount, currency = str(value["amountMinor"]), str(value.get("currency"))
            whole = re.fullmatch(r"0|-?[1-9][0-9]{0,18}", amount) and -(1 << 63) <= int(amount) < (1 << 63)
            if not whole or not re.fullmatch(r"[A-Z]{3}", currency):
                raise ValueError("custd: invalid storefront money")
        for child in value.values():
            _check_money(child)


# Time plans


def annotation_schema(schema: TimePlanAnnotationSchema) -> None:
    """Refuse a type or field that is named twice."""
    for name, values in (("allowedTypes", schema.allowedTypes), ("fields", schema.fields)):
        if values is not None and len(values) != len(set(values)):
            raise ValueError(f"custd: time-plan field {name} contains duplicate values")


def threshold_cue(cue: TimePlanThresholdCue) -> None:
    """Refuse a cue that names no remaining threshold, or two."""
    if (cue.remainingMs is None) == (cue.remainingFractionBps is None):
        raise ValueError("custd: a time-plan threshold cue must have one remaining threshold")


def time_plan_definition(definition: TimePlanDefinition) -> None:
    """Refuse more than 16 threshold cues, or two with one trigger."""
    triggers = [(cue.remainingMs, cue.remainingFractionBps) for cue in definition.thresholdCues or []]
    if len(triggers) > 16 or len(triggers) != len(set(triggers)):
        raise ValueError("custd: a time plan takes at most 16 threshold cues with different triggers")

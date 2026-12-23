"""Trace, log and service-health reads over a tenant's telemetry (on ``client.analytics``).

The request members keep the names the service reads, which start with a capital letter. The
contract requires every member: send an empty string, zero or false for a filter you do not want,
and ``TELEMETRY_DEFAULT_TIME`` for a time the service should choose. Times are RFC 3339.
"""

from __future__ import annotations

from datetime import timedelta
from typing import Any, NotRequired, TypedDict

# The service reads this as "no time given": To becomes now, and From 24 hours before To.
TELEMETRY_DEFAULT_TIME = "0001-01-01T00:00:00Z"


class TelemetryTraceFilter(TypedDict):
    ServiceName: str
    HTTPRoute: str
    MinDurationMS: int
    ErrorsOnly: bool
    From: str
    To: str
    Limit: int
    Cursor: str


class TelemetryLogFilter(TypedDict):
    ServiceName: str
    Severity: str
    TraceID: str
    Route: str
    Contains: str
    From: str
    To: str
    Limit: int
    Cursor: str


class TelemetryLogContextRequest(TypedDict):
    """``Window`` is the time on each side of ``Anchor``; zero means two minutes."""

    ServiceName: str
    TraceID: str
    Anchor: str
    Window: timedelta
    Limit: int


class TelemetryIncidentRequest(TypedDict):
    TraceID: str
    IssueUUID: str
    SiteUUID: str
    Service: str
    Route: str
    From: str
    To: str


class TelemetryTraceSummary(TypedDict):
    traceId: str
    serviceName: str
    durationMs: int
    spanCount: int
    errorCount: int
    startTime: str
    httpRoute: NotRequired[str]
    statusCode: NotRequired[int]
    siteUuid: NotRequired[str]
    releaseName: NotRequired[str]
    commitSha: NotRequired[str]


class TelemetrySpan(TypedDict):
    spanId: str
    serviceName: str
    startTime: str
    durationMs: int
    parentSpanId: NotRequired[str]
    route: NotRequired[str]
    httpStatus: NotRequired[int]
    statusCode: NotRequired[str]
    dbSystem: NotRequired[str]
    dbSqlShape: NotRequired[str]


class TelemetryTrace(TypedDict):
    """One trace's spans, earliest first."""

    summary: TelemetryTraceSummary
    spans: list[TelemetrySpan]
    source: str


class TelemetryLogEntry(TypedDict):
    timestamp: str
    serviceName: str
    body: str
    severity: NotRequired[str]
    traceId: NotRequired[str]
    route: NotRequired[str]
    environment: NotRequired[str]
    commitSha: NotRequired[str]


class TelemetryServiceDependency(TypedDict):
    callerService: str
    calleeService: str
    callKind: str
    callCount: int
    errorCount: int
    p50Ms: int
    p95Ms: int
    p99Ms: int


class TelemetryRuntimeHealth(TypedDict):
    """``telemetryCoverage`` tells code that sends no telemetry apart from code with no errors."""

    serviceName: str
    openErrors: int
    errorRate: float
    p95Ms: int
    telemetryCoverage: str
    route: NotRequired[str]
    lastSeenAt: NotRequired[str]


class TelemetryIncidentContext(TypedDict):
    """One investigation's trace, logs, health and dependencies; a part that was not found is absent."""

    anchor: str
    trace: NotRequired[TelemetryTrace]
    logs: NotRequired[list[TelemetryLogEntry]]
    health: NotRequired[TelemetryRuntimeHealth]
    dependencies: NotRequired[list[TelemetryServiceDependency]]
    # The service declares no shape for this.
    codeEvidence: NotRequired[Any]
    nextCalls: NotRequired[list[str]]


class TelemetrySavedQuery(TypedDict):
    """A saved query. When saving, an empty ``queryUuid`` creates one and the service sets both times."""

    queryUuid: str
    queryName: str
    signalKind: str
    filter: dict[str, Any]
    createdAt: str
    updatedAt: str


class _TelemetryPage(TypedDict):
    count: int
    hasMore: bool
    source: str
    cursor: NotRequired[str]


class TelemetryTraceResponse(_TelemetryPage):
    data: TelemetryTrace


class TelemetryTraceSearchResponse(_TelemetryPage):
    data: list[TelemetryTraceSummary]


class TelemetryLogSearchResponse(_TelemetryPage):
    data: list[TelemetryLogEntry]


class TelemetryDependenciesResponse(_TelemetryPage):
    data: list[TelemetryServiceDependency]


class TelemetryRuntimeHealthResponse(_TelemetryPage):
    data: TelemetryRuntimeHealth


class TelemetrySavedQueryListResponse(_TelemetryPage):
    data: list[TelemetrySavedQuery]

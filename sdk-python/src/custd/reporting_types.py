"""Reporting response DTOs shared by the rendered widget, prepared-data and report-export reads.

They import nothing from the client so that ``client.py`` and the operation modules can both
build on them.
"""

from __future__ import annotations

from typing import Literal, NotRequired, TypedDict

CanonicalUnit = Literal["W", "kW", "Wh", "kWh", "V", "A", "L", "Cel", "By", "1"]
PreparedDataNextActionKind = Literal["none", "poll", "retry", "rotate", "escalate"]
RenderedEmailDeliveryOutcome = Literal["deferred", "remote_accepted", "terminal_failure", "spam_complaint"]
RenderedEmailDeliveryRoute = Literal["shared_pool", "dedicated", "mailbox"]
RenderedUnit = Literal[
    "currency_per_unit",
    "count",
    "milliseconds",
    "bytes",
    "percent",
    "currency",
    "W",
    "kW",
    "Wh",
    "kWh",
    "V",
    "A",
    "L",
    "Cel",
    "L/s",
    "score",
]
ReportingComparison = Literal["previous_period", "previous_year"]
ReportingExportFormat = Literal["csv", "xlsx", "html", "pdf", "svg", "png", "parquet", "manifest"]
ReportingReconciliationStatus = Literal["available", "stale", "unavailable"]
ReportingRetryability = Literal["none", "bounded"]
ReportingSourceAvailability = Literal["available", "unavailable"]


class PreparedDataNextAction(TypedDict):
    action: PreparedDataNextActionKind
    maxRetries: NotRequired[int]
    pollAfterSeconds: NotRequired[int]


class PreparedDataProvenance(TypedDict):
    owner: str
    generation: NotRequired[str]
    sourceUrn: NotRequired[str]
    watermark: NotRequired[str]


class PreparedDataWarning(TypedDict):
    code: str
    message: str


class ReportingSourceContribution(TypedDict):
    sourceKey: str
    sourceSeriesKey: str
    availability: ReportingSourceAvailability
    value: NotRequired[float]
    unit: NotRequired[CanonicalUnit]
    observedAt: NotRequired[str]
    freshnessSeconds: NotRequired[int]
    stale: NotRequired[bool]
    selected: NotRequired[bool]


class ReportingSourceDivergence(TypedDict):
    detected: bool
    absoluteDifference: NotRequired[float]
    relativeDifference: NotRequired[float]


class ReportingReconciliation(TypedDict):
    """How a value was chosen when several sources report the same series."""

    tenantKey: str
    seriesKey: str
    status: ReportingReconciliationStatus
    availability: ReportingSourceAvailability
    divergence: ReportingSourceDivergence
    value: NotRequired[float]
    unit: NotRequired[CanonicalUnit]
    observedAt: NotRequired[str]
    selectedSourceKey: NotRequired[str]
    selectedSourceSeries: NotRequired[str]
    contributingSources: NotRequired[list[ReportingSourceContribution]]


class ReportingSourceRange(TypedDict):
    start: str
    end: str


class RenderedMetricTrust(TypedDict):
    """The time coverage and source reconciliation behind one rendered value."""

    calculationVersion: NotRequired[str]
    coverageStart: NotRequired[str]
    coverageEnd: NotRequired[str]
    freshnessMs: NotRequired[int]
    windowCoverage: NotRequired[float]
    sourceRange: NotRequired[ReportingSourceRange]
    reconciliation: NotRequired[ReportingReconciliation]
    warnings: NotRequired[list[str]]


class RenderedEmailDeliveryRecipient(TypedDict):
    recipientId: str
    outcome: RenderedEmailDeliveryOutcome
    deliveryRoute: NotRequired[RenderedEmailDeliveryRoute]
    occurredAt: str


class RenderedEmailDelivery(TypedDict):
    complete: bool
    recipients: list[RenderedEmailDeliveryRecipient]


class RenderedLabelValue(TypedDict):
    uuid: str
    displayName: str


class RenderedLabelMetadata(TypedDict):
    definitionUuid: str
    key: str
    displayName: str
    sensitivity: str
    values: list[RenderedLabelValue]


class ReportExportArtifact(TypedDict):
    artifactKey: str
    fallbackForFormat: NotRequired[ReportingExportFormat]
    filename: str
    format: ReportingExportFormat
    id: str
    mediaType: str
    objectBytes: int
    objectSha256: str
    rendererVersion: NotRequired[str]
    warnings: NotRequired[list[str]]


class ReportExportProgressCounter(TypedDict):
    count: int
    key: str


class ReportExportJob(TypedDict):
    """One report export job, from a dashboard or a completed run, and its artifacts."""

    artifacts: NotRequired[list[ReportExportArtifact]]
    attemptCount: int
    cancellationReason: NotRequired[str]
    cleanupAttempts: int
    cleanupState: str
    dashboardKey: str
    expiresAt: NotRequired[str]
    failureCategory: NotRequired[str]
    failureMessage: NotRequired[str]
    finishedAt: NotRequired[str]
    formats: list[ReportingExportFormat]
    id: str
    nextAttemptAt: NotRequired[str]
    nextCleanupAt: NotRequired[str]
    packGeneration: int
    packKey: str
    parametersDigest: str
    progressCounters: NotRequired[list[ReportExportProgressCounter]]
    progressStage: str
    queuedAt: str
    snapshotSha256: NotRequired[str]
    startedAt: NotRequired[str]
    state: str

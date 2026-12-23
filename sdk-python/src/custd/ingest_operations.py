"""Ingest-api operations beside event sending.

``client.admin.ingest`` reprocesses rejected events, reads monitoring and data-path
diagnostics, runs the legacy cleanup and integrity checks, and plans and runs scoped
generated-data cleanup jobs. ``client.admin.get_account`` reads the caller's account document.

The module functions are the credential-free collector routes: ``collect_event`` and
``collect_events`` send browser events with a Site's public write key, ``ErrorCaptureClient``
relays allowlisted error metadata to the Sentry-compatible envelope route,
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
from typing import Any, Literal, NotRequired, Self, TypedDict, cast

from ._wire import answer, decode, public_request, request
from .admin_site_insights import SiteReport
from .client import (
    AdminClient,
    AdminTransport,
    EventEnvelope,
    RequestError,
    RetryableError,
    TransportResult,
    ValidationError,
    apply_environment_label,
    assert_secure_or_local_http,
    default_admin_transport,
    no_redirect_transport,
    prepare_event,
    quote_path,
    validate_event,
)
from .version import IDENTITY, VERSION

# IngestDiagnosticsSection names one route of the ingest diagnostics snapshot. Every section
# answers the same whole snapshot.
IngestDiagnosticsSection = Literal["ingest", "buffers", "database", "segments", "reporting"]
INGEST_DIAGNOSTICS_SECTIONS: tuple[IngestDiagnosticsSection, ...] = (
    "ingest",
    "buffers",
    "database",
    "segments",
    "reporting",
)

AUTH_DOMAIN_MONITORING_KEY_HEADER = "X-Custd-Auth-Domain-Monitoring-Key"
EFFECTIVE_COMPANY_HEADER = "X-Custd-Effective-Company"
DEFAULT_PUBLIC_TIMEOUT_SECONDS = 15.0
MAX_COLLECT_BATCH = 1000


class Account(TypedDict):
    companySlug: str
    effectiveCompanySlug: NotRequired[str]
    email: str
    roles: list[str]
    permissions: list[str]


class IngestCleanupResult(TypedDict):
    deletedRaw: int
    deletedEvents: int
    deletedRejected: int


class IngestIntegrityResult(TypedDict):
    checkedCount: int
    orphanedUUIDs: list[str]


IngestStatusCounts = TypedDict(
    "IngestStatusCounts",
    {
        "2xx": int,
        "4xx": int,
        "5xx": int,
    },
)


class IngestDiagnosticsIngestState(TypedDict):
    available: bool
    requestRatePerSecond: float
    statusCounts: IngestStatusCounts
    p95LatencyMs: float
    activeRequests: int


class IngestJetStreamCluster(TypedDict):
    replicaCount: int
    leader: NotRequired[str]
    replicated: bool
    allReplicasCurrent: bool


class IngestJetStreamStreamState(TypedDict):
    messages: int
    bytes: int
    subjects: int
    cluster: IngestJetStreamCluster


class IngestJetStreamConsumerState(TypedDict):
    numWaiting: int
    maxAckPending: int
    ackPendingUtilization: float
    slowConsumer: bool
    deliveredStreamSequence: int
    deliveredConsumerSequence: int
    ackFloorStreamSequence: int
    ackFloorConsumerSequence: int
    sequenceGap: int


class IngestJetStreamState(TypedDict):
    available: bool
    stream: NotRequired[str]
    consumer: NotRequired[str]
    pending: int
    ackPending: int
    redelivered: int
    consumerActive: bool
    retentionSecondsLeft: int
    streamState: IngestJetStreamStreamState
    consumerState: IngestJetStreamConsumerState


class IngestSegmentState(TypedDict):
    available: bool
    pending: int
    verified: int
    failed: int
    oldestPendingAgeSeconds: int
    compactedVerified: int
    compactedFailed: int
    rollupVerified: int
    rollupFailed: int
    compactionEligibleSources: int
    compactionEstimatedObjectReduction: int


class IngestRollupSchedulerState(TypedDict):
    intervalSeconds: int
    nextRunAt: str
    leaderWorkerId: str
    queuedRuns: int
    runningRuns: int
    failedRuns: int
    queuedJobs: int
    claimedJobs: int
    failedJobs: int
    latestRunStatus: str


class IngestWorkerState(TypedDict):
    available: bool
    enabled: bool
    backlog: int
    lagSeconds: int
    failed: int
    lastSuccessUnix: int
    lastFailureUnix: int
    lastFailureReason: str
    scheduler: NotRequired[IngestRollupSchedulerState]


class IngestObjectStorageState(TypedDict):
    available: bool
    acceptedRawLandingPending: int
    acceptedRawLandingOldestPendingAgeSeconds: int
    acceptedRawLandingWritingLeases: int
    acceptedRawLandingFailedObjects: int
    acceptedRawLandingConsolidationEligibleWindows: int
    acceptedRawLandingConsolidationSourceObjects: int
    acceptedRawLandingConsolidationEstimatedObjectReduction: int
    acceptedRawLandingS3UploadFailuresTotal: int
    acceptedRawLandingObjectGroupsPerSecond: float
    acceptedRawLandingUploadDurationMs: float
    acceptedRawLandingVerificationDurationMs: float
    acceptedRawLandingDBMetadataDurationMs: float
    acceptedRawLandingObjectGroupSizeAverage: float
    acceptedRawLandingObjectGroupSizeMax: float
    acceptedRawLandingObjectLimiterSaturation: float


class IngestBufferState(TypedDict):
    jetstream: IngestJetStreamState
    segments: IngestSegmentState
    compaction: IngestWorkerState
    rollups: IngestWorkerState
    s3: IngestObjectStorageState


class IngestTopStatement(TypedDict):
    query: str
    calls: int
    totalExecMs: float
    meanExecMs: float
    rowsReturned: int
    walBytes: int


class IngestWaitEvent(TypedDict):
    type: str
    event: str
    count: int


class IngestTableSize(TypedDict):
    tableName: str
    rowEstimate: int
    totalBytes: int
    tableBytes: int
    indexBytes: int


class IngestDatabasePoolState(TypedDict):
    available: bool
    active: int
    waiting: int
    walBytes: int
    topStatements: NotRequired[list[IngestTopStatement]]
    writeStatements: list[IngestTopStatement]
    waitEvents: NotRequired[list[IngestWaitEvent]]
    tableSizes: NotRequired[list[IngestTableSize]]


class IngestDatabaseState(TypedDict):
    core: IngestDatabasePoolState
    raw: IngestDatabasePoolState
    bytesPerEvent: int


class IngestReportingState(TypedDict):
    available: bool
    freshSource: str
    archiveSource: str
    missingWindows: int


class IngestSilentDropState(TypedDict):
    dropRatePerSecond: float


class IngestStageProgress(TypedDict):
    classification: str
    depth: int
    drainRatePerSecond: NotRequired[float]
    etaSeconds: NotRequired[int]
    retentionExpirySeconds: NotRequired[int]
    note: NotRequired[str]


class IngestPipelineStage(TypedDict):
    name: str
    status: str
    headline: str
    detailKey: str
    progress: NotRequired[IngestStageProgress]


class IngestDiagnosticsSnapshot(TypedDict):
    status: str
    generatedAt: str
    ingest: IngestDiagnosticsIngestState
    buffers: IngestBufferState
    database: IngestDatabaseState
    segments: IngestSegmentState
    reporting: IngestReportingState
    silentDrops: IngestSilentDropState
    pipeline: list[IngestPipelineStage]


class IngestMonitoringAlert(TypedDict):
    id: str
    type: str
    title: str
    message: str


class IngestMonitoringAlertList(TypedDict):
    alerts: list[IngestMonitoringAlert]


class IngestMonitoringSummary(TypedDict):
    ingest_requests_total: int
    ingest_errors_total: int
    event_segments_verified_rows_total: int
    raw_events_landed_total: int
    raw_storage_s3_total: int
    raw_landing_s3_upload_failures_total: int


class IngestReprocessOutcome(TypedDict):
    uuid: str
    success: bool
    error: NotRequired[str]


class IngestReprocessResult(TypedDict):
    processed: int
    succeeded: int
    failed: int
    outcomes: list[IngestReprocessOutcome]


class SystemMonitoringTotals(TypedDict):
    ingest_requests_total: int
    ingest_errors_total: int
    raw_events_landed_total: int
    raw_landing_s3_upload_failures_total: int
    data_safety_invariant_violations_total: int
    storage_usage_collector_last_success_timestamp: int
    claim_backlog_count: int
    claim_backlog_oldest_age_seconds: int


class SystemMonitoringTenant(TypedDict):
    companySlug: str
    companyName: str
    rankReason: str
    attributedStorageBytes: int
    effectiveLimitBytes: int
    percentUsed: float
    rejectedEvents: NotRequired[int]


class SystemMonitoringSummary(TypedDict):
    generatedAt: str
    totals: SystemMonitoringTotals
    topTenants: list[SystemMonitoringTenant]


class CleanupJetStreamSelection(TypedDict):
    stream: str
    consumers: NotRequired[list[str]]
    executionStatus: NotRequired[str]


class CleanupPlanScope(TypedDict):
    mode: str
    reason: NotRequired[str]
    tenantSlug: NotRequired[str]
    eventTypeSlug: NotRequired[str]
    startedAt: NotRequired[str]
    endedAt: NotRequired[str]
    approvedS3Prefixes: list[str]
    jetStream: NotRequired[list[CleanupJetStreamSelection]]
    jetStreamExecution: NotRequired[str]


class CleanupPlanItem(TypedDict):
    phase: str
    dataClass: str
    storagePrefix: NotRequired[str]
    selectedCount: int
    selectedBytes: int
    executionStatus: NotRequired[str]


class CleanupPlan(TypedDict):
    planUuid: str
    mode: str
    status: str
    reason: NotRequired[str]
    selectedRows: int
    selectedObjects: int
    estimatedBytes: int
    scope: CleanupPlanScope
    items: NotRequired[list[CleanupPlanItem]]
    createdAt: NotRequired[str]


class CleanupPlanList(TypedDict):
    plans: list[CleanupPlan]


class CleanupPlanCreateRequest(TypedDict):
    mode: str
    reason: NotRequired[str]
    dryRun: bool
    execute: bool
    approvedBy: NotRequired[str]
    approvedS3Prefixes: list[str]
    eventTypeSlug: NotRequired[str]
    startedAt: NotRequired[str]
    endedAt: NotRequired[str]
    jetStream: NotRequired[list[CleanupJetStreamSelection]]


class CleanupApproval(TypedDict):
    Identity: str
    ExpiresAt: str


class CleanupObjectProgress(TypedDict):
    sourceKind: str
    cursorDirection: str
    cursorId: int
    cursorReceivedAt: NotRequired[str]
    batchNumber: int
    lastBatchIdentity: NotRequired[str]
    ledgerSelectedCount: int
    providerAcknowledgedCount: int
    providerRequestCount: int
    providerFailureCount: int
    selectedBytes: int
    retryCount: int
    pendingBatchIdentity: NotRequired[str]
    pendingBatchKeyCount: int
    pendingBatchAttemptCount: NotRequired[int]
    pendingBatchTerminal: NotRequired[bool]
    lastProgressAt: str
    version: int


class CleanupJobItem(TypedDict):
    id: int
    jobId: int
    phase: str
    dataClass: str
    storagePrefix: str
    selectedCount: int
    selectedBytes: int
    deletedCount: int
    verifiedCount: int
    status: str
    failureReason: NotRequired[str]
    objectProgress: NotRequired[CleanupObjectProgress]


class CleanupJob(TypedDict):
    jobId: int
    jobUuid: str
    status: str
    tenantSlug: str
    scopeHash: str
    holdKind: str
    approval: CleanupApproval
    failureReason: NotRequired[str]
    items: list[CleanupJobItem]
    createdAt: str


class CleanupJobList(TypedDict):
    jobs: list[CleanupJob]


class CleanupJobCreateRequest(TypedDict):
    mode: str
    reason: str
    tenantSlug: NotRequired[str]
    eventTypeSlug: NotRequired[str]
    startedAt: NotRequired[str]
    endedAt: NotRequired[str]
    approvedS3Prefixes: list[str]
    jetStream: NotRequired[list[CleanupJetStreamSelection]]
    approval: CleanupApproval


class CleanupJobProof(TypedDict):
    jobUuid: str
    status: str
    proof: Any


class EventIngestReceipt(TypedDict):
    success: bool
    eventUuid: str


class EventIngestProblem(TypedDict):
    type: NotRequired[str]
    title: NotRequired[str]
    status: NotRequired[int]
    detail: NotRequired[str]
    code: NotRequired[str]
    instance: NotRequired[str]
    traceId: NotRequired[str]
    fields: NotRequired[dict[str, str]]
    safeNextAction: NotRequired[str]
    requestId: NotRequired[str]
    retryability: NotRequired[str]
    nextAction: NotRequired[dict[str, Any]]


class EventIngestResult(TypedDict):
    eventUuid: str
    success: bool
    status: int
    error: NotRequired[EventIngestProblem]


class SendEventsResponse(TypedDict):
    success: bool
    results: list[EventIngestResult]
    acceptedEventIds: list[str]


class ErrorCaptureFrame(TypedDict):
    filename: str
    lineno: int
    colno: NotRequired[int]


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


class ErrorCaptureResult(TypedDict):
    outcome: str
    status: NotRequired[int]


MobileErrorPlatform = Literal["javascript", "react-native", "ios", "android"]
MobileErrorMode = Literal["handled", "unhandled"]


class MobileErrorFrame(TypedDict):
    """One stack frame; ``filename`` is relative and ``lineno`` starts at 1."""

    filename: str
    lineno: int
    colno: NotRequired[int]
    function: NotRequired[str]


class MobileErrorReport(TypedDict):
    """The whole allowlisted report, with 1 to 24 frames. There is no field for a message."""

    platform: MobileErrorPlatform
    exceptionType: str
    frames: list[MobileErrorFrame]
    mode: MobileErrorMode
    environment: str
    eventId: NotRequired[str]
    release: NotRequired[str]
    correlationId: NotRequired[str]
    userKeyHash: NotRequired[str]


class MobileErrorCaptureResult(TypedDict):
    """What became of one report.

    ``status`` is absent when Custd did not answer. ``eventId`` comes with an accepted report and
    ``retryAfterSeconds`` with a limited one.
    """

    outcome: Literal["accepted", "limited", "rejected", "unavailable"]
    status: NotRequired[int]
    eventId: NotRequired[str]
    retryAfterSeconds: NotRequired[int]


class AuthDomainMonitoringInventory(TypedDict):
    hosts: list[str]
    pausedHosts: list[str]
    retiredHosts: list[str]


class IngestAdminClient:
    """Operates the tenant's stored events and generated-data cleanup on ingest-api."""

    def __init__(self, admin: AdminClient) -> None:
        self._admin = admin

    def reprocess(self) -> IngestReprocessResult:
        """Reprocess the tenant's rejected events and report each outcome."""
        return decode(IngestReprocessResult, request(self._admin, "POST", "/api/v1/reprocess"))

    def monitoring_summary(self) -> IngestMonitoringSummary:
        """Return the tenant's ingest counters."""
        return decode(IngestMonitoringSummary, request(self._admin, "GET", "/api/v1/monitoring/summary"))

    def monitoring_alerts(self) -> IngestMonitoringAlertList:
        """Return the tenant's active ingest alerts. The route answers a bare list."""
        alerts = request(self._admin, "GET", "/api/v1/monitoring/alerts")
        if alerts is not None and not isinstance(alerts, list):
            raise ValueError("custd: monitoring alerts response must be a JSON array")
        return decode(IngestMonitoringAlertList, {"alerts": alerts})

    def system_monitoring_summary(self) -> SystemMonitoringSummary:
        """Return the platform-wide monitoring view; system administrators only."""
        return decode(SystemMonitoringSummary, request(self._admin, "GET", "/api/v1/system/monitoring/summary"))

    def diagnostics(self, section: IngestDiagnosticsSection) -> IngestDiagnosticsSnapshot:
        """Return the data-path diagnostics snapshot from one section's route."""
        if section not in INGEST_DIAGNOSTICS_SECTIONS:
            raise ValueError(f"custd: unknown ingest diagnostics section {section!r}")
        return decode(IngestDiagnosticsSnapshot, request(self._admin, "GET", f"/api/v1/diagnostics/{section}"))

    def cleanup(self) -> IngestCleanupResult:
        """Delete the tenant's expired raw, event and rejected rows."""
        return decode(IngestCleanupResult, request(self._admin, "POST", "/api/v1/admin/cleanup"))

    def check_integrity(self) -> IngestIntegrityResult:
        """Check stored events against their raw objects and list the orphans."""
        return decode(IngestIntegrityResult, request(self._admin, "POST", "/api/v1/admin/integrity"))

    def list_cleanup_plans(self) -> CleanupPlanList:
        """Return the tenant's recent cleanup plans."""
        return decode(CleanupPlanList, request(self._admin, "GET", _CLEANUP_PLANS_PATH))

    def create_cleanup_plan(self, body: CleanupPlanCreateRequest) -> CleanupPlan:
        """Preview a generated-data cleanup."""
        return decode(CleanupPlan, request(self._admin, "POST", _CLEANUP_PLANS_PATH, body=dict(body)))

    def list_cleanup_jobs(self) -> CleanupJobList:
        """Return the tenant's cleanup jobs."""
        return decode(CleanupJobList, self._cleanup_job_request("GET", _CLEANUP_JOBS_PATH))

    def create_cleanup_job(self, body: CleanupJobCreateRequest) -> CleanupJob:
        """Enqueue a scoped cleanup job."""
        return decode(CleanupJob, request(self._admin, "POST", _CLEANUP_JOBS_PATH, body=dict(body)))

    def get_cleanup_job(self, job_uuid: str) -> CleanupJob:
        """Return one cleanup job and its phases."""
        return decode(CleanupJob, self._cleanup_job_request("GET", _cleanup_job_path(job_uuid)))

    def cancel_cleanup_job(self, job_uuid: str) -> CleanupJob:
        """Cancel a cleanup job and return its state."""
        return decode(CleanupJob, self._cleanup_job_request("POST", _cleanup_job_path(job_uuid)))

    def get_cleanup_job_proof(self, job_uuid: str) -> CleanupJobProof:
        """Return a completed job's proof; an unfinished job is a conflict."""
        return decode(CleanupJobProof, self._cleanup_job_request("GET", _cleanup_job_path(job_uuid) + "/proof"))

    def _cleanup_job_request(self, method: str, path: str) -> object:
        """Send a cleanup-job read or cancel, naming the configured acting company in the
        only place ingest-api reads it; unset, the credential's own company applies."""
        company = self._admin._client.acting_company_slug
        headers = {EFFECTIVE_COMPANY_HEADER: company} if company else None
        return request(self._admin, method, path, headers=headers)


_CLEANUP_PLANS_PATH = "/api/v1/admin/cleanup/plans"
_CLEANUP_JOBS_PATH = "/api/v1/cleanup/jobs"


def _cleanup_job_path(job_uuid: str) -> str:
    return f"{_CLEANUP_JOBS_PATH}/{quote_path(job_uuid)}"


def _get_account(admin: AdminClient) -> Account:
    """Read the authenticated caller's account document from /api/v1/account/me."""
    return decode(Account, request(admin, "GET", "/api/v1/account/me"))


def collect_event(
    api_base_url: str,
    event: EventEnvelope,
    *,
    write_key: str,
    origin: str,
    timeout: float = DEFAULT_PUBLIC_TIMEOUT_SECONDS,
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
    timeout: float = DEFAULT_PUBLIC_TIMEOUT_SECONDS,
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
    headers = {
        "Content-Type": "application/json",
        "Authorization": f"Bearer {write_key}",
        "Origin": origin,
        "X-Custd-Sdk": IDENTITY,
    }
    return public_request(api_base_url, "POST", path, payload, headers, timeout, transport)


def read_shared_site_report(
    api_base_url: str,
    token: str,
    *,
    timeout: float = DEFAULT_PUBLIC_TIMEOUT_SECONDS,
    transport: AdminTransport | None = None,
) -> SiteReport:
    """Read the site report a share link opens. The share token is the only authority."""
    if not token.strip():
        raise ValueError("custd: shared site report requires a share token")
    path = f"/api/v1/shared-site-reports/{quote_path(token)}"
    body = public_request(api_base_url, "GET", path, None, {"X-Custd-Sdk": IDENTITY}, timeout, transport)
    return decode(SiteReport, body)


def read_auth_domain_monitoring_inventory(
    api_base_url: str,
    monitoring_key: str,
    *,
    timeout: float = DEFAULT_PUBLIC_TIMEOUT_SECONDS,
    transport: AdminTransport | None = None,
) -> AuthDomainMonitoringInventory:
    """Return the realm hostnames the external checker may probe; the monitoring key is its credential."""
    if not monitoring_key.strip():
        raise ValueError("custd: auth domain monitoring requires a monitoring key")
    headers = {"X-Custd-Sdk": IDENTITY, AUTH_DOMAIN_MONITORING_KEY_HEADER: monitoring_key}
    path = "/api/v1/auth-domain-monitoring/inventory"
    body = public_request(api_base_url, "GET", path, None, headers, timeout, transport)
    return decode(AuthDomainMonitoringInventory, body)


DEFAULT_CUSTD_API_URL = "https://api.custd.com"
ERROR_CAPTURE_PLATFORMS = ("javascript", "go")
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
_CAPTURE_FILENAME = re.compile(r"^[A-Za-z0-9_.+\[\]-]{1,128}\.(go|[cm]?js|jsx|tsx?|bundle)$")
_CAPTURE_ID = re.compile(r"^[a-f0-9]{32}$")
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
    thread-safe refilling 20-capture burst bucket with at most four concurrent sends, never retries,
    and reports capture failures as outcomes rather than exceptions.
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
            try:
                result = self._transport(
                    "POST", url, body, {"Content-Type": "text/plain"}, ERROR_CAPTURE_TIMEOUT_SECONDS
                )
            except (OSError, RequestError):
                return ErrorCaptureResult(outcome="unavailable")
            status = int(result["status"])
            return ErrorCaptureResult(outcome="accepted" if 200 <= status < 300 else "rejected", status=status)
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
        if event.get("userKeyHash"):
            payload["user"] = {"id": event["userKeyHash"]}
        lines = [json.dumps(header), json.dumps({"type": "event"}), json.dumps(payload, ensure_ascii=False)]
        return "\n".join(lines).encode("utf-8")


def _valid_capture(event: ErrorCaptureEvent) -> bool:
    optional = (
        (event.get("release"), _CAPTURE_RELEASE),
        (event.get("eventId"), _CAPTURE_ID),
        (event.get("correlationId"), _CAPTURE_CORRELATION),
        (event.get("userKeyHash"), _CAPTURE_USER_KEY_HASH),
    )
    if (
        event.get("platform") not in ERROR_CAPTURE_PLATFORMS
        or event.get("mode") not in ERROR_CAPTURE_MODES
        or not _CAPTURE_TYPE.match(str(event.get("exceptionType", "")))
        or not _CAPTURE_ENVIRONMENT.match(str(event.get("environment", "")))
        or any(value and not pattern.match(str(value)) for value, pattern in optional)
        or len(event.get("frames", [])) > 24
        or not isinstance(event.get("message") or "", str)
    ):
        return False
    return all(_valid_frame(cast(dict[str, Any], frame)) for frame in event.get("frames", []))


def _valid_frame(frame: dict[str, Any]) -> bool:
    lineno = frame.get("lineno")
    colno = frame.get("colno", 0)
    return (
        bool(_CAPTURE_FILENAME.match(str(frame.get("filename", ""))))
        and isinstance(lineno, int)
        and 1 <= lineno <= 1_000_000
        and isinstance(colno, int)
        and 0 <= colno <= 2**31 - 1
    )


class MobileErrorCaptureClient:
    """Sends a mobile app's errors from before sign-in, with a Site's ``site_mk_`` mobile error key.

    Like ``ErrorCaptureClient`` it never retries and reports failures as outcomes, not exceptions.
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
        headers = {"Content-Type": "application/json", MOBILE_ERROR_KEY_HEADER: self._mobile_key}
        url = self._base_url + "/api/v1/errors/mobile/intake"
        try:
            result = self._transport("POST", url, payload, headers, ERROR_CAPTURE_TIMEOUT_SECONDS)
        except (OSError, RequestError, RetryableError):
            return MobileErrorCaptureResult(outcome="unavailable")
        return _mobile_capture_result(result)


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

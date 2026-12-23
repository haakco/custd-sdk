"""A project environment's server-side app: declaration, deploys, removal, read-back and GitHub."""

from __future__ import annotations

import json
from typing import Literal, NotRequired, TypedDict, TypeVar
from urllib.parse import urlencode

from .client import AdminTransport, CustdClient, _decode_dto, problem_request_error, quote_path

# Problem codes app hosting answers with, beyond the generic ones.
REMOVAL_NOT_CONFIRMED_CODE = "removal_not_confirmed"
"""A removal whose confirmation does not name the project environment it removes; nothing was removed."""
ENVIRONMENT_LIMIT_REACHED_CODE = "environment_limit_reached"
"""A first declaration past the company's limit of server-side app environments."""
INVALID_LIMIT_CODE = "invalid_limit"
"""An environment limit outside 0 to 100."""
NO_DATABASE_CODE = "no_database"
"""An export of an app that has no database."""
DATABASE_EXPORT_REFUSED_CODE = "database_export_refused"
"""Hosting's refusal of an export or download, in its own words."""
DATABASE_EXPORT_NOT_FOUND_CODE = "database_export_not_found"
"""A download of an export the app does not have."""
LOG_HISTORY_RANGE_TOO_LONG_CODE = "log_history_range_too_long"
"""A log-history window longer than six hours."""
LOG_HISTORY_TOO_OLD_CODE = "log_history_too_old"
"""A log-history window older than 30 days."""
INVALID_LOG_HISTORY_RANGE_CODE = "invalid_log_history_range"
"""Malformed start, end or limit parameters on a log-history request."""
DATABASE_RESTORE_NOT_CONFIRMED_CODE = "database_restore_not_confirmed"
"""A database restore without confirm: true."""
DATABASE_RESTORE_REFUSED_CODE = "database_restore_refused"
"""Hosting's refusal of a database restore, in its own words."""
DATABASE_RESTORE_NOT_FOUND_CODE = "database_restore_not_found"
"""A read of a database restore the app does not have."""
NOT_PROVISIONED_CODE = "not_provisioned"
"""The app's environment has not been created yet."""
INVALID_SCHEDULE_KEY_CODE = "invalid_schedule_key"
"""A malformed scheduled job key."""
INVALID_SCHEDULE_RUN_CODE = "invalid_schedule_run"
"""A malformed scheduled job run name."""
HOSTING_CONFLICT_CODE = "hosting_conflict"
"""An active conflicting run prevents queuing an immediate schedule run."""
NOT_PER_ORGANISATION_DATABASE_CODE = "not_per_organisation_database"
"""Org-database endpoints require database.perOrganisation = true in the declaration."""
ORG_DATABASE_NOT_READY_CODE = "org_database_not_ready"
"""The organisation database is not yet provisioned for that operation."""
CONFIRM_REQUIRED_CODE = "confirm_required"
"""A destructive org-database operation requires confirm: true."""
BUCKET_NOT_DECLARED_CODE = "bucket_not_declared"
"""The project environment has no declared bucket."""
BUCKET_RESTORE_NOT_CONFIRMED_CODE = "bucket_restore_not_confirmed"
"""A bucket object restore without confirm: true."""
INVALID_BUCKET_RESTORE_REQUEST_CODE = "invalid_bucket_restore_request"
"""A bucket object restore missing key or versionId."""
BUCKET_OBJECT_NOT_FOUND_CODE = "bucket_object_not_found"
"""The named object or version was not found in the bucket."""
INVALID_BUCKET_VERSION_QUERY_CODE = "invalid_bucket_version_query"
"""Malformed prefix, marker or limit parameters on a bucket version listing."""
BUCKET_OPERATION_REFUSED_CODE = "bucket_operation_refused"
"""Hosting's refusal of a bucket object operation, in its own words."""


class AppHostingEnvironment(TypedDict):
    companySlug: str
    projectEnvironmentUuid: str


class AppHostingServerResources(TypedDict):
    """CPU and memory requests and limits. A zero or omitted limit means none."""

    cpuRequestMillicores: int
    memoryRequestMib: int
    cpuLimitMillicores: NotRequired[int]
    memoryLimitMib: NotRequired[int]


class AppHostingEnvVar(TypedDict):
    """One public (non-secret) value. DATABASE_URL, S3_* and CUSTD_* names are reserved."""

    name: str
    value: str


class AppHostingSecretEnv(TypedDict):
    """One secret environment value, by name only. Its value is written with set_secret."""

    name: str


class AppHostingSchedule(TypedDict):
    """Named recurring job run from the app's release bundle with the server's environment."""

    key: str
    command: list[str]
    cron: str
    timezone: NotRequired[str]
    timeoutSeconds: NotRequired[int]


class AppHostingServer(TypedDict):
    """The app server. runCommand starts it, run in sourceRoot (omitted for the repository root).

    buildCommand builds the server in sourceRoot; a compiled runtime's build must write the
    executable runCommand names.

    systemPackages are up to 16 unique operating system package names the build installs. secrets
    name values written with set_secret; the server starts once every one has a value.
    """

    repositorySelectionUuid: str
    runCommand: list[str]
    runtime: Literal["dotnet", "go", "laravel", "node", "python", "ruby", "rust"]
    healthPath: str
    resources: AppHostingServerResources
    port: int
    sourceRoot: NotRequired[str]
    sourceExclude: NotRequired[list[str]]
    buildCommand: NotRequired[list[str]]
    runtimeVersion: NotRequired[str]
    packageSize: NotRequired[Literal["1x", "2x", "3x"]]
    extraStorageGib: NotRequired[int]
    systemPackages: NotRequired[list[str]]
    env: NotRequired[list[AppHostingEnvVar]]
    secrets: NotRequired[list[AppHostingSecretEnv]]
    schedules: NotRequired[list[AppHostingSchedule]]
    # Up to 16 path prefixes on the app's own domain proxied to the server, such as "/api/" for
    # SPA + API or "/" for full SSR. Omitted means "/api/" with a static release, "/" without one.
    routes: NotRequired[list[str]]


class AppHostingDatabase(TypedDict):
    """The app's PostgreSQL database. migrationCommand runs once per release, before it serves.

    storageGib is the database server's data disk in whole GiB (1-1024); omitted means the server default of 2.
    """

    engine: Literal["postgres"]
    extensions: NotRequired[list[str]]
    migrationCommand: NotRequired[list[str]]
    perOrganisation: NotRequired[bool]
    storageGib: NotRequired[int]


class AppHostingStorageVolume(TypedDict):
    """One managed NVMe storage volume mounted under /data/*."""

    key: str
    mountPath: str
    sizeMib: int


AppHostingBucketVersioningMode = Literal["off", "enabled", "suspended"]


class AppHostingBucket(TypedDict):
    packageGib: int
    versioning: NotRequired[AppHostingBucketVersioningMode]
    noncurrentRetentionDays: NotRequired[int]


class AppHostingDeclaration(TypedDict):
    """What the app needs. An omitted database or bucket is not provisioned."""

    server: AppHostingServer
    database: NotRequired[AppHostingDatabase]
    bucket: NotRequired[AppHostingBucket]
    storage: NotRequired[list[AppHostingStorageVolume]]


class AppHostingOrgDatabase(TypedDict):
    companyUuid: str
    projectEnvironmentUuid: str
    organisationUuid: str
    databaseKey: str
    state: str
    readyForTraffic: bool
    currentRelease: str
    targetRelease: str
    createdAt: str
    updatedAt: str
    hostingDatabaseUuid: NotRequired[str]
    lastMigrationRunName: NotRequired[str]
    lastMigrationExitCode: NotRequired[int]
    failureReason: NotRequired[str]
    retiredAt: NotRequired[str]
    dropAfter: NotRequired[str]


class AppHostingOrgDatabaseList(TypedDict):
    orgDatabases: list[AppHostingOrgDatabase]


class AppHostingFleetMigrationTarget(TypedDict):
    migrationUuid: str
    organisationUuid: str
    databaseKey: str
    state: str
    updatedAt: str
    hostingRunName: NotRequired[str]
    exitCode: NotRequired[int]
    failureReason: NotRequired[str]


class AppHostingFleetMigration(TypedDict):
    migrationUuid: str
    companyUuid: str
    projectEnvironmentUuid: str
    releaseVersion: str
    state: str
    totalCount: int
    completedCount: int
    failedCount: int
    startedAt: str
    updatedAt: str
    targets: list[AppHostingFleetMigrationTarget]
    completedAt: NotRequired[str]


class AppHostingOrgDatabaseRestoreRequest(TypedDict):
    confirm: bool
    recoveryTargetTime: NotRequired[str]


class AppHostingScopedDatabaseRestore(TypedDict):
    uuid: str
    databaseUuid: str
    status: str
    phase: str
    requestedAt: str
    failureReason: str | None
    completedAt: str | None


class AppHostingOrgDatabaseRetireRequest(TypedDict):
    confirm: bool
    retainDays: NotRequired[int]


class AppHostingDeclarationResponse(TypedDict):
    declaration: AppHostingDeclaration
    revision: int


class AppHostingRemovalReceipt(TypedDict):
    """What a removal's caller keeps: a reference to quote, when deleting the environment was
    approved, and until when backups can still restore the data. After dataRecoverableUntil nothing
    of the app's data remains."""

    reference: str
    deletionApprovedAt: NotRequired[str]
    dataRecoverableUntil: NotRequired[str]


class AppHostingStatus(TypedDict):
    state: Literal["provisioning", "applying", "ready", "failed", "removing", "removed"]
    declaredRevision: int
    appliedRevision: int
    attempts: int
    deployPending: bool
    removalRequested: bool
    running: bool
    nextAttemptAt: NotRequired[str]
    observedAt: NotRequired[str]
    reasonCode: NotRequired[
        Literal[
            "hosting_refused",
            "environment_create_refused",
            "hosting_environment_missing",
            "apply_unavailable",
            "apply_failed",
            "build_failed",
            "retries_exhausted",
            "timed_out",
            "removal_refused",
            "source_unavailable",
            "source_archive_too_large",
        ]
    ]
    reasonDetail: NotRequired[str]
    sourceCommitSha: NotRequired[str]
    removal: NotRequired[AppHostingRemovalReceipt]
    """The removal's receipt, once Hosting has accepted it; absent before then."""


class AppHostingLogEntry(TypedDict):
    container: str
    lines: list[str]


class AppHostingLogs(TypedDict):
    entries: list[AppHostingLogEntry]
    readable: bool
    detail: NotRequired[str]


class AppHostingDatabaseBackup(TypedDict):
    state: str
    lastSuccessAt: NotRequired[str]
    detail: NotRequired[str]


class AppHostingDatabaseStatus(TypedDict):
    name: str
    engine: str
    extensions: list[str]
    backup: NotRequired[AppHostingDatabaseBackup]
    retirementStatus: NotRequired[str]
    retirementFailure: NotRequired[str]


class AppHostingLogHistoryQuery(TypedDict):
    start: NotRequired[str]
    end: NotRequired[str]
    limit: NotRequired[int]


class AppHostingLogHistory(TypedDict):
    start: str
    end: str
    entries: list[AppHostingLogEntry]
    excludedEntries: int
    readable: bool
    truncated: bool
    detail: NotRequired[str]


class AppHostingDatabaseRestoreRequest(TypedDict):
    exportId: str
    confirm: bool


class AppHostingDatabaseRestore(TypedDict):
    id: str
    status: str
    phase: str
    isOpen: bool
    holdsWriters: bool
    requestedAt: NotRequired[str]
    completedAt: NotRequired[str]
    failure: NotRequired[str]


class AppHostingScheduleJob(TypedDict):
    key: str
    name: str
    schedule: str
    timezone: str
    concurrencyPolicy: str
    activeRuns: int
    suspended: bool
    lastScheduledAt: NotRequired[str]
    lastSucceededAt: NotRequired[str]


class AppHostingScheduleRun(TypedDict):
    name: str
    kind: str
    status: str
    command: NotRequired[str]
    durationSeconds: NotRequired[int]
    finishedAt: NotRequired[str]
    image: NotRequired[str]
    message: NotRequired[str]
    observedAt: NotRequired[str]
    processKey: NotRequired[str]
    reason: NotRequired[str]
    release: NotRequired[str]
    retryOf: NotRequired[str]
    revision: NotRequired[str]
    scheduledAt: NotRequired[str]
    startedAt: NotRequired[str]


class AppHostingScheduleJobs(TypedDict):
    source: str
    jobs: list[AppHostingScheduleJob]
    runs: list[AppHostingScheduleRun]
    detail: NotRequired[str]


class AppHostingScheduleRunLog(TypedDict):
    source: str
    output: str
    name: str
    detail: NotRequired[str]


class AppHostingScheduleRunAccepted(TypedDict):
    scheduleKey: str
    runToken: str
    runName: str
    message: str


class AppHostingBucketVersioningStatus(TypedDict):
    mode: str
    state: str
    noncurrentRetentionDays: NotRequired[int]
    appliedMode: NotRequired[str]
    appliedRetentionDays: NotRequired[int]
    appliedAt: NotRequired[str]
    error: NotRequired[str]


class AppHostingBucketStatus(TypedDict):
    name: str
    status: str
    capacityBytes: int
    usageStale: bool
    usedBytes: NotRequired[int]
    statusMessage: NotRequired[str]
    versioning: NotRequired[AppHostingBucketVersioningStatus]


class AppHostingBucketVersionQuery(TypedDict):
    prefix: NotRequired[str]
    keyMarker: NotRequired[str]
    versionIdMarker: NotRequired[str]
    limit: NotRequired[int]


class AppHostingBucketObjectVersion(TypedDict):
    key: str
    versionId: str
    isLatest: bool
    isDeleteMarker: bool
    size: int
    lastModified: NotRequired[str]
    etag: NotRequired[str]


class AppHostingBucketObjectVersionPage(TypedDict):
    versions: list[AppHostingBucketObjectVersion]
    truncated: bool
    nextKeyMarker: NotRequired[str]
    nextVersionIdMarker: NotRequired[str]


class AppHostingBucketObjectRestoreRequest(TypedDict):
    key: str
    versionId: str
    confirm: bool


class AppHostingBucketObjectRestore(TypedDict):
    key: str
    sourceVersionId: str
    restoredVersionId: NotRequired[str]
    etag: NotRequired[str]
    restoredAt: NotRequired[str]


class AppHostingResourceStatus(TypedDict):
    databases: list[AppHostingDatabaseStatus]
    buckets: list[AppHostingBucketStatus]


class AppHostingGitHubConnect(TypedDict):
    expiresAt: str
    installUrl: str
    authorizeUrl: NotRequired[str]


class AppHostingGitHubCallbackRequest(TypedDict):
    state: str
    code: str
    installationId: NotRequired[int]


class AppHostingGitHubRepository(TypedDict):
    fullName: str
    defaultBranch: str
    id: int
    private: bool


class AppHostingGitHubCallbackInstallation(TypedDict):
    accountLogin: str
    repositories: list[AppHostingGitHubRepository]
    installationId: int


class AppHostingGitHubCallback(AppHostingGitHubCallbackInstallation):
    installations: NotRequired[list[AppHostingGitHubCallbackInstallation]]


class AppHostingGitHubRepositoryRequest(TypedDict):
    installationId: int
    repositoryId: int


class AppHostingGitHubRepositorySelection(TypedDict):
    repositorySelectionUuid: str
    repositoryFullName: str
    status: Literal["active", "suspended", "removed"]
    installationId: int
    repositoryId: int


class AppHostingSelectedRepository(TypedDict):
    """connected is false, with no repository, until one is selected."""

    connected: bool
    repository: NotRequired[AppHostingGitHubRepositorySelection]


class AppHostingEnvironmentSummary(TypedDict):
    projectEnvironmentUuid: str
    state: Literal["provisioning", "applying", "ready", "failed", "removing", "removed"]
    declaredRevision: int
    appliedRevision: int
    deployPending: bool
    removalRequested: bool
    running: bool
    observedAt: NotRequired[str]
    reasonCode: NotRequired[str]


class AppHostingEnvironmentList(TypedDict):
    environments: list[AppHostingEnvironmentSummary]


class AppHostingGitHubShownRepository(TypedDict):
    fullName: str
    id: int


class AppHostingGitHubInstallation(TypedDict):
    status: Literal["active", "suspended", "removed"]
    accountLogin: str
    repositories: list[AppHostingGitHubShownRepository]
    installationId: int


class AppHostingGitHubConnection(TypedDict):
    """Whether the Custd GitHub App is configured, and each installation's shown repositories."""

    installations: list[AppHostingGitHubInstallation]
    configured: bool


class AppHostingEnvironmentLimitRequest(TypedDict):
    """A platform operator's new limit for a company, 0 to 100."""

    limit: int


class AppHostingPoolBudget(TypedDict):
    """One pool budget. A remaining dimension is negative when more is held than the recorded pool."""

    cpuRequestMillicores: int
    memoryRequestMib: int
    storageLimitMib: int


class AppHostingPool(TypedDict):
    """Custd's Hosting capacity in units and what is left; each is None when Hosting records no pool."""

    units: int | None
    total: AppHostingPoolBudget | None
    remaining: AppHostingPoolBudget | None


class AppHostingExtraStoragePolicy(TypedDict):
    blockGb: int
    maxGib: int
    stepGib: int


class AppHostingPackageSpec(TypedDict):
    appFilesFloorGib: int
    cpuMillicores: int
    memoryMib: int
    size: str
    storageGib: int


class AppHostingEnvironmentLimit(TypedDict):
    """How many server-side app environments the company may hold and holds.

    Only a platform operator sees hostingPool, or hostingPoolDetail when it could not be read.
    """

    limit: int
    used: int
    extraStorage: NotRequired[AppHostingExtraStoragePolicy]
    hostingPool: NotRequired[AppHostingPool]
    hostingPoolDetail: NotRequired[str]
    packages: NotRequired[list[AppHostingPackageSpec]]


class AppHostingDatabaseExport(TypedDict):
    """One export of the app's database, downloadable before expiresAt. id is what a download names."""

    id: str
    status: str
    format: str
    restoreTool: str
    downloadable: bool
    restorable: NotRequired[bool]
    requestedAt: NotRequired[str]
    completedAt: NotRequired[str]
    expiresAt: NotRequired[str]
    capturedAt: NotRequired[str]
    sizeBytes: NotRequired[int]
    failureReason: NotRequired[str]
    sourceLabel: NotRequired[str]


class AppHostingDatabaseExportList(TypedDict):
    """The app's exports, newest first."""

    exports: list[AppHostingDatabaseExport]


class AppHostingDatabaseExportDownload(TypedDict):
    """A short-lived link to one export file. It hands over every row of the database: keep it out of logs."""

    url: str
    fileName: str
    restoreTool: str
    expiresAt: NotRequired[str]


class AppHostingDomainRequest(TypedDict):
    """The domain to add and the half of the app it serves."""

    hostname: str
    target: Literal["pages", "server"]


class AppHostingDomainRecord(TypedDict):
    """One DNS record to add."""

    purpose: Literal["ownership", "routing"]
    type: str
    name: str
    value: str


class AppHostingDomain(TypedDict):
    """One of the app's own domains, with the DNS records to add now.

    ``companyDomain`` is the company domain that covers the name, or the one to prove first. In
    ``proof_needed``, ``records`` carries that company domain's TXT record, which proves every name
    under it; it is empty when the record is not known until the next check.
    """

    id: str
    hostname: str
    target: Literal["pages", "server"]
    state: Literal["proof_needed", "dns_pending", "https_pending", "ready", "removing"]
    records: list[AppHostingDomainRecord]
    main: bool
    companyDomain: NotRequired[str]


class AppHostingDomainList(TypedDict):
    """The app's own domains, oldest first."""

    domains: list[AppHostingDomain]


class AppHostingBackupSource(TypedDict):
    """One retained native database capture that can be prepared for a restore."""

    id: str
    label: str
    format: str
    restoreTool: str
    scopeLabel: str
    capturedAt: NotRequired[str]
    expiresAt: NotRequired[str]


class AppHostingBackupSourceList(TypedDict):
    """The app's retained native database captures and the state of their catalogue."""

    status: str
    sources: list[AppHostingBackupSource]
    failureReason: NotRequired[str]


_DTO = TypeVar("_DTO")


class AppHostingClient:
    """Each call names the company and its project environment."""

    def __init__(self, client: CustdClient, transport: AdminTransport) -> None:
        self._client = client
        self._transport = transport

    def declare(self, env: AppHostingEnvironment, declaration: AppHostingDeclaration) -> AppHostingDeclarationResponse:
        return self._call(AppHostingDeclarationResponse, "PUT", env, "/declaration", dict(declaration))

    def list(self, company_slug: str) -> AppHostingEnvironmentList:
        """The company's server-side apps."""
        return self._send(AppHostingEnvironmentList, "GET", _company_path(company_slug))

    def github(self, env: AppHostingEnvironment) -> AppHostingGitHubConnection:
        """The company's GitHub connection, so a client without a browser callback can select a repository."""
        return self._call(AppHostingGitHubConnection, "GET", env, "/github")

    def declaration(self, env: AppHostingEnvironment) -> AppHostingDeclarationResponse:
        """The latest declared revision."""
        return self._call(AppHostingDeclarationResponse, "GET", env, "/declaration")

    def repository(self, env: AppHostingEnvironment) -> AppHostingSelectedRepository:
        """The environment's selected repository."""
        return self._call(AppHostingSelectedRepository, "GET", env, "/github/repository")

    def set_secret(self, env: AppHostingEnvironment, name: str, value: str) -> None:
        """Write the value of a secret the latest declaration names; no call returns it."""
        secret = name.strip()
        if not secret:
            raise ValueError("custd: app hosting secret needs a name")
        self._exchange("PUT", self._path(env, f"/secrets/{quote_path(secret)}"), {"value": value})

    def give_server_credential(self, env: AppHostingEnvironment) -> None:
        """Give the app's server a new Custd credential in its reserved CUSTD_* secrets; it is never returned."""
        self._exchange("POST", self._path(env, "/server-credential"))

    def deploy(self, env: AppHostingEnvironment) -> AppHostingStatus:
        """Schedule a build of the selected repository's default branch."""
        return self._call(AppHostingStatus, "POST", env, "/deploys")

    def remove(self, env: AppHostingEnvironment, confirm: str) -> AppHostingStatus:
        """Schedule removal of the app server, database and bucket.

        confirm must name the project environment's UUID again, so a caller names what it removes;
        app-delivery refuses any other value with ``removal_not_confirmed``. The receipt arrives on a
        later status once Hosting accepts the removal.
        """
        confirmation = confirm.strip()
        if not confirmation:
            raise ValueError("custd: app hosting removal needs the project environment UUID as its confirmation")
        return self._call(AppHostingStatus, "DELETE", env, f"?confirm={quote_path(confirmation)}")

    def environment_limit(self, company_slug: str) -> AppHostingEnvironmentLimit:
        """How many server-side app environments the company may hold and holds."""
        return self._send(AppHostingEnvironmentLimit, "GET", _limit_path(company_slug))

    def set_environment_limit(
        self, company_slug: str, request: AppHostingEnvironmentLimitRequest
    ) -> AppHostingEnvironmentLimit:
        """Change the company's limit. Only a Custd platform operator may."""
        return self._send(AppHostingEnvironmentLimit, "PUT", _limit_path(company_slug), dict(request))

    def request_database_export(
        self, env: AppHostingEnvironment, source_id: str | None = None
    ) -> AppHostingDatabaseExport:
        """Ask for an export of the app's live database, as the owner does before removal.

        ``source_id`` names one of ``database_backup_sources`` to export instead.
        """
        body: dict[str, object] | None = {"sourceId": source_id} if source_id else None
        return self._call(AppHostingDatabaseExport, "POST", env, "/database-exports", body)

    def database_exports(self, env: AppHostingEnvironment) -> AppHostingDatabaseExportList:
        """The app's database exports, without links."""
        return self._call(AppHostingDatabaseExportList, "GET", env, "/database-exports")

    def download_database_export(self, env: AppHostingEnvironment, export_id: str) -> AppHostingDatabaseExportDownload:
        """A short-lived link to one finished export."""
        export = export_id.strip()
        if not export:
            raise ValueError("custd: app hosting export download needs an export id")
        return self._call(
            AppHostingDatabaseExportDownload, "POST", env, f"/database-exports/{quote_path(export)}/download"
        )

    def database_backup_sources(self, env: AppHostingEnvironment) -> AppHostingBackupSourceList:
        """The retained native backup captures of the app's live database."""
        return self._call(AppHostingBackupSourceList, "GET", env, "/database-backup-sources")

    def refresh_database_backup_sources(self, env: AppHostingEnvironment) -> AppHostingBackupSourceList:
        """Ask Hosting to look for new backup captures, then return the retained ones."""
        return self._call(AppHostingBackupSourceList, "POST", env, "/database-backup-sources/refresh")

    def domains(self, env: AppHostingEnvironment) -> AppHostingDomainList:
        """The app's own domains."""
        return self._call(AppHostingDomainList, "GET", env, "/domains")

    def add_domain(self, env: AppHostingEnvironment, request: AppHostingDomainRequest) -> AppHostingDomain:
        """Add a domain.

        A name a proven company domain covers goes straight on to its routing records; otherwise
        it returns the company domain's TXT record, which proves every name under it.
        """
        return self._call(AppHostingDomain, "POST", env, "/domains", dict(request))

    def check_domain(self, env: AppHostingEnvironment, domain_id: str) -> AppHostingDomain:
        """Check a domain's DNS. Call it after each DNS change."""
        return self._call(AppHostingDomain, "POST", env, f"{_domain_suffix(domain_id)}/check")

    def make_domain_main(self, env: AppHostingEnvironment, domain_id: str) -> AppHostingDomain:
        """Make a ready domain the server's main address."""
        return self._call(AppHostingDomain, "POST", env, f"{_domain_suffix(domain_id)}/main")

    def remove_domain(self, env: AppHostingEnvironment, domain_id: str) -> None:
        """Stop sign-in on the domain at once and start removing it."""
        self._exchange("DELETE", self._path(env, _domain_suffix(domain_id)))

    def status(self, env: AppHostingEnvironment) -> AppHostingStatus:
        return self._call(AppHostingStatus, "GET", env, "/status")

    def logs(self, env: AppHostingEnvironment) -> AppHostingLogs:
        return self._call(AppHostingLogs, "GET", env, "/logs")

    def resources(self, env: AppHostingEnvironment) -> AppHostingResourceStatus:
        return self._call(AppHostingResourceStatus, "GET", env, "/resources")

    def connect_github(self, env: AppHostingEnvironment) -> AppHostingGitHubConnect:
        """Start connecting GitHub; open installUrl in a browser."""
        return self._call(AppHostingGitHubConnect, "POST", env, "/github/connect")

    def complete_github(
        self, env: AppHostingEnvironment, request: AppHostingGitHubCallbackRequest
    ) -> AppHostingGitHubCallback:
        return self._call(AppHostingGitHubCallback, "POST", env, "/github/callback", dict(request))

    def select_repository(
        self, env: AppHostingEnvironment, request: AppHostingGitHubRepositoryRequest
    ) -> AppHostingGitHubRepositorySelection:
        return self._call(AppHostingGitHubRepositorySelection, "POST", env, "/github/repository", dict(request))

    def log_history(
        self, env: AppHostingEnvironment, query: AppHostingLogHistoryQuery | None = None
    ) -> AppHostingLogHistory:
        """Retained container log lines for one window."""
        suffix = "/log-history"
        if query:
            params: dict[str, str] = {}
            start = (query.get("start") or "").strip()
            end = (query.get("end") or "").strip()
            limit = query.get("limit")
            if start:
                params["start"] = start
            if end:
                params["end"] = end
            if limit is not None and limit > 0:
                params["limit"] = str(limit)
            if params:
                suffix = f"{suffix}?{urlencode(params)}"
        return self._call(AppHostingLogHistory, "GET", env, suffix)

    def request_database_restore(
        self, env: AppHostingEnvironment, request: AppHostingDatabaseRestoreRequest
    ) -> AppHostingDatabaseRestore:
        """Overwrite the app's live database from one finished export; confirm must be True."""
        export_id = request["exportId"].strip()
        if not export_id:
            raise ValueError("custd: app hosting database restore needs an export id")
        return self._call(
            AppHostingDatabaseRestore,
            "POST",
            env,
            "/database-restores",
            {"exportId": export_id, "confirm": request["confirm"]},
        )

    def database_restore(self, env: AppHostingEnvironment, restore_id: str) -> AppHostingDatabaseRestore:
        """Read one database restore operation's status and phase."""
        restore = restore_id.strip()
        if not restore:
            raise ValueError("custd: app hosting database restore needs a restore id")
        return self._call(AppHostingDatabaseRestore, "GET", env, f"/database-restores/{quote_path(restore)}")

    def schedules(self, env: AppHostingEnvironment) -> AppHostingScheduleJobs:
        """List each declared scheduled job's current state and recent runs."""
        return self._call(AppHostingScheduleJobs, "GET", env, "/schedules")

    def schedule_run_log(self, env: AppHostingEnvironment, run_name: str) -> AppHostingScheduleRunLog:
        """Read one scheduled job run's container output on demand."""
        run = run_name.strip()
        if not run:
            raise ValueError("custd: app hosting schedule run log needs a run name")
        return self._call(AppHostingScheduleRunLog, "GET", env, f"/schedules/runs/{quote_path(run)}/log")

    def pause_schedule(self, env: AppHostingEnvironment, key: str) -> None:
        """Pause future scheduled runs of one declared job."""
        self._exchange("POST", self._path(env, f"{_schedule_suffix(key)}/pause"))

    def resume_schedule(self, env: AppHostingEnvironment, key: str) -> None:
        """Resume future scheduled runs of one paused declared job."""
        self._exchange("POST", self._path(env, f"{_schedule_suffix(key)}/resume"))

    def run_schedule_now(self, env: AppHostingEnvironment, key: str) -> AppHostingScheduleRunAccepted:
        """Queue an immediate run of one declared job."""
        return self._call(AppHostingScheduleRunAccepted, "POST", env, f"{_schedule_suffix(key)}/run")

    def list_org_databases(self, env: AppHostingEnvironment) -> AppHostingOrgDatabaseList:
        """List every per-organisation PostgreSQL database in the project environment."""
        return self._call(AppHostingOrgDatabaseList, "GET", env, "/org-databases")

    def ensure_org_database(self, env: AppHostingEnvironment, organisation_uuid: str) -> AppHostingOrgDatabase:
        """Provision and migrate one organisation's dedicated PostgreSQL database."""
        org = _require_org_id(organisation_uuid)
        return self._call(AppHostingOrgDatabase, "POST", env, "/org-databases", {"organisationUuid": org})

    def org_database(self, env: AppHostingEnvironment, organisation_uuid: str) -> AppHostingOrgDatabase:
        """Return one organisation database with live traffic readiness."""
        org = _require_org_id(organisation_uuid)
        return self._call(AppHostingOrgDatabase, "GET", env, f"/org-databases/{quote_path(org)}")

    def start_org_database_fleet_migration(
        self, env: AppHostingEnvironment, release_version: str = ""
    ) -> AppHostingFleetMigration:
        """Run database migrations across active organisation databases."""
        payload: dict[str, object] = {"releaseVersion": release_version.strip()} if release_version.strip() else {}
        return self._call(AppHostingFleetMigration, "POST", env, "/org-databases/migrate", payload)

    def org_database_fleet_migration(
        self, env: AppHostingEnvironment, migration_uuid: str
    ) -> AppHostingFleetMigration:
        """Read a tracked fleet migration and its target statuses."""
        mig = _require_migration_id(migration_uuid)
        return self._call(AppHostingFleetMigration, "GET", env, f"/org-databases/migrations/{quote_path(mig)}")

    def retry_org_database_fleet_migration(
        self, env: AppHostingEnvironment, migration_uuid: str
    ) -> AppHostingFleetMigration:
        """Retry only failed or incomplete targets in a fleet migration."""
        mig = _require_migration_id(migration_uuid)
        return self._call(AppHostingFleetMigration, "POST", env, f"/org-databases/migrations/{quote_path(mig)}/retry")

    def restore_org_database(
        self, env: AppHostingEnvironment, organisation_uuid: str, request: AppHostingOrgDatabaseRestoreRequest
    ) -> AppHostingScopedDatabaseRestore:
        """Trigger a scoped PITR restore of a single organisation database."""
        org = _require_org_id(organisation_uuid)
        return self._call(
            AppHostingScopedDatabaseRestore, "POST", env, f"/org-databases/{quote_path(org)}/restore", dict(request)
        )

    def retire_org_database(
        self, env: AppHostingEnvironment, organisation_uuid: str, request: AppHostingOrgDatabaseRetireRequest
    ) -> AppHostingOrgDatabase:
        """Schedule one organisation database for Hosting retirement after retention."""
        org = _require_org_id(organisation_uuid)
        return self._call(
            AppHostingOrgDatabase, "POST", env, f"/org-databases/{quote_path(org)}/retire", dict(request)
        )

    def list_bucket_versions(
        self, env: AppHostingEnvironment, query: AppHostingBucketVersionQuery | None = None
    ) -> AppHostingBucketObjectVersionPage:
        """List object versions in the project environment's private bucket."""
        suffix = "/bucket/versions"
        if query:
            limit = query.get("limit")
            if limit is not None and limit < 0:
                raise ValueError("custd: app hosting bucket version limit must be positive")
            params: dict[str, str] = {}
            prefix = query.get("prefix") or ""
            key_marker = query.get("keyMarker") or ""
            version_id_marker = query.get("versionIdMarker") or ""
            if prefix:
                params["prefix"] = prefix
            if key_marker:
                params["keyMarker"] = key_marker
            if version_id_marker:
                params["versionIdMarker"] = version_id_marker
            if limit is not None and limit > 0:
                params["limit"] = str(limit)
            if params:
                suffix = f"{suffix}?{urlencode(params)}"
        return self._call(AppHostingBucketObjectVersionPage, "GET", env, suffix)

    def restore_bucket_object(
        self, env: AppHostingEnvironment, request: AppHostingBucketObjectRestoreRequest
    ) -> AppHostingBucketObjectRestore:
        """Restore a prior version of a bucket object as the current object; confirm must be True."""
        key = request["key"].strip()
        if not key:
            raise ValueError("custd: app hosting bucket object restore needs a key")
        version_id = request["versionId"].strip()
        if not version_id:
            raise ValueError("custd: app hosting bucket object restore needs a version id")
        return self._call(
            AppHostingBucketObjectRestore,
            "POST",
            env,
            "/bucket/restore",
            {"key": key, "versionId": version_id, "confirm": request["confirm"]},
        )

    def _call(
        self,
        dto: type[_DTO],
        method: str,
        env: AppHostingEnvironment,
        suffix: str,
        payload: dict[str, object] | None = None,
    ) -> _DTO:
        return self._send(dto, method, self._path(env, suffix), payload)

    @staticmethod
    def _path(env: AppHostingEnvironment, suffix: str) -> str:
        environment = env["projectEnvironmentUuid"].strip()
        if not environment:
            raise ValueError("custd: app hosting needs a company slug and a project environment UUID")
        return f"{_company_path(env['companySlug'])}/{quote_path(environment)}{suffix}"

    def _send(self, dto: type[_DTO], method: str, path: str, payload: dict[str, object] | None = None) -> _DTO:
        body = self._exchange(method, path, payload)
        return _decode_dto(dto, json.loads(body) if isinstance(body, str) else body)

    def _exchange(self, method: str, path: str, payload: dict[str, object] | None = None) -> object:
        result = self._transport(
            method, self._client.base_url + path, payload, self._client._headers(), self._client.timeout
        )
        status = int(result["status"])
        if not 200 <= status < 300:
            raise problem_request_error(status, result.get("body"), "app hosting")
        return result.get("body")


def _company_path(company_slug: str) -> str:
    company = company_slug.strip()
    if not company:
        raise ValueError("custd: app hosting needs a company slug")
    return f"/api/v1/app-hosting/companies/{quote_path(company)}/environments"


def _domain_suffix(domain_id: str) -> str:
    domain = domain_id.strip()
    if not domain:
        raise ValueError("custd: app hosting domain needs an id")
    return f"/domains/{quote_path(domain)}"


def _schedule_suffix(key: str) -> str:
    trimmed = key.strip()
    if not trimmed:
        raise ValueError("custd: app hosting schedule needs a key")
    return f"/schedules/{quote_path(trimmed)}"


def _limit_path(company_slug: str) -> str:
    company = company_slug.strip()
    if not company:
        raise ValueError("custd: app hosting needs a company slug")
    return f"/api/v1/app-hosting/companies/{quote_path(company)}/environment-limit"


def _require_org_id(organisation_uuid: str) -> str:
    org = organisation_uuid.strip()
    if not org:
        raise ValueError("custd: org database needs an organisation uuid")
    return org


def _require_migration_id(migration_uuid: str) -> str:
    mig = migration_uuid.strip()
    if not mig:
        raise ValueError("custd: org database fleet migration needs a migration uuid")
    return mig

"""A project environment's server-side app: declaration, deploys, removal, read-back and GitHub."""

from __future__ import annotations

import json
from typing import Literal, NotRequired, TypedDict, TypeVar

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
    buildCommand: NotRequired[list[str]]
    runtimeVersion: NotRequired[str]
    systemPackages: NotRequired[list[str]]
    env: NotRequired[list[AppHostingEnvVar]]
    secrets: NotRequired[list[AppHostingSecretEnv]]


class AppHostingDatabase(TypedDict):
    """The app's PostgreSQL database. migrationCommand runs once per release, before it serves."""

    engine: Literal["postgres"]
    extensions: NotRequired[list[str]]
    migrationCommand: NotRequired[list[str]]


class AppHostingBucket(TypedDict):
    packageGib: int


class AppHostingDeclaration(TypedDict):
    """What the app needs. An omitted database or bucket is not provisioned."""

    server: AppHostingServer
    database: NotRequired[AppHostingDatabase]
    bucket: NotRequired[AppHostingBucket]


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


class AppHostingDatabaseStatus(TypedDict):
    name: str
    engine: str
    extensions: list[str]
    retirementStatus: NotRequired[str]
    retirementFailure: NotRequired[str]


class AppHostingBucketStatus(TypedDict):
    name: str
    status: str
    capacityBytes: int
    usageStale: bool
    usedBytes: NotRequired[int]
    statusMessage: NotRequired[str]


class AppHostingResourceStatus(TypedDict):
    databases: list[AppHostingDatabaseStatus]
    buckets: list[AppHostingBucketStatus]


class AppHostingGitHubConnect(TypedDict):
    expiresAt: str
    installUrl: str


class AppHostingGitHubCallbackRequest(TypedDict):
    state: str
    code: str
    installationId: int


class AppHostingGitHubRepository(TypedDict):
    fullName: str
    defaultBranch: str
    id: int
    private: bool


class AppHostingGitHubCallback(TypedDict):
    accountLogin: str
    repositories: list[AppHostingGitHubRepository]
    installationId: int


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


class AppHostingEnvironmentLimit(TypedDict):
    """How many server-side app environments the company may hold and holds.

    Only a platform operator sees hostingPool, or hostingPoolDetail when it could not be read.
    """

    limit: int
    used: int
    hostingPool: NotRequired[AppHostingPool]
    hostingPoolDetail: NotRequired[str]


class AppHostingDatabaseExport(TypedDict):
    """One export of the app's database, downloadable before expiresAt. id is what a download names."""

    id: str
    status: str
    format: str
    restoreTool: str
    downloadable: bool
    requestedAt: NotRequired[str]
    completedAt: NotRequired[str]
    expiresAt: NotRequired[str]
    sizeBytes: NotRequired[int]
    failureReason: NotRequired[str]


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
    """One of the app's own domains, with the DNS records to add now."""

    id: str
    hostname: str
    target: Literal["pages", "server"]
    state: Literal["proof_needed", "dns_pending", "https_pending", "ready", "removing"]
    records: list[AppHostingDomainRecord]
    main: bool


class AppHostingDomainList(TypedDict):
    """The app's own domains, oldest first."""

    domains: list[AppHostingDomain]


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

    def request_database_export(self, env: AppHostingEnvironment) -> AppHostingDatabaseExport:
        """Ask for an export of the app's live database, as the owner does before removal."""
        return self._call(AppHostingDatabaseExport, "POST", env, "/database-exports")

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

    def domains(self, env: AppHostingEnvironment) -> AppHostingDomainList:
        """The app's own domains."""
        return self._call(AppHostingDomainList, "GET", env, "/domains")

    def add_domain(self, env: AppHostingEnvironment, request: AppHostingDomainRequest) -> AppHostingDomain:
        """Add a domain and return the DNS record that proves its ownership."""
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


def _limit_path(company_slug: str) -> str:
    company = company_slug.strip()
    if not company:
        raise ValueError("custd: app hosting needs a company slug")
    return f"/api/v1/app-hosting/companies/{quote_path(company)}/environment-limit"

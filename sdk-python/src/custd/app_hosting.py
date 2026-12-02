"""A project environment's server-side app: declaration, deploys, removal, read-back and GitHub."""

from __future__ import annotations

import json
from typing import Literal, NotRequired, TypedDict, TypeVar

from .client import AdminTransport, CustdClient, _decode_dto, problem_request_error, quote_path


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


class AppHostingServer(TypedDict):
    repositorySelectionUuid: str
    runtime: Literal["dotnet", "go", "laravel", "node", "php", "python", "ruby", "rust"]
    healthPath: str
    resources: AppHostingServerResources
    port: int
    runtimeVersion: NotRequired[str]
    env: NotRequired[list[AppHostingEnvVar]]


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

    def deploy(self, env: AppHostingEnvironment) -> AppHostingStatus:
        """Schedule a build of the selected repository's default branch."""
        return self._call(AppHostingStatus, "POST", env, "/deploys")

    def remove(self, env: AppHostingEnvironment) -> AppHostingStatus:
        """Schedule removal of the app server, database and bucket."""
        return self._call(AppHostingStatus, "DELETE", env, "")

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
        environment = env["projectEnvironmentUuid"].strip()
        if not environment:
            raise ValueError("custd: app hosting needs a company slug and a project environment UUID")
        path = f"{_company_path(env['companySlug'])}/{quote_path(environment)}{suffix}"
        return self._send(dto, method, path, payload)

    def _send(self, dto: type[_DTO], method: str, path: str, payload: dict[str, object] | None = None) -> _DTO:
        result = self._transport(
            method, self._client.base_url + path, payload, self._client._headers(), self._client.timeout
        )
        status = int(result["status"])
        if not 200 <= status < 300:
            raise problem_request_error(status, result.get("body"), "app hosting")
        body = result.get("body")
        return _decode_dto(dto, json.loads(body) if isinstance(body, str) else body)


def _company_path(company_slug: str) -> str:
    company = company_slug.strip()
    if not company:
        raise ValueError("custd: app hosting needs a company slug")
    return f"/api/v1/app-hosting/companies/{quote_path(company)}/environments"

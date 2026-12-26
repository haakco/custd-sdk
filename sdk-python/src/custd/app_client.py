"""Application server façade grouping environment-scoped Custd capabilities."""

from __future__ import annotations

from collections.abc import Callable
from dataclasses import dataclass, field
from typing import TYPE_CHECKING

from ._app_steps_2_to_6 import (
    AppApiKeysClient,
    AppEntitlementsClient,
    AppFeatureFlagsClient,
    AppImportsClient,
    AppInboxClient,
    AppJobsClient,
    AppPdfClient,
    AppSearchClient,
    AppTeamsClient,
    AppWebhooksClient,
)
from ._wire import AdminRequestOptions
from .admin_auth_project_calls import (
    AppAuditEventBatch,
    AppPrincipalAuthorityDecision,
    AppPrincipalAuthorityRequest,
    AppProcessingConfig,
    AppProcessingCreateJobRequest,
    AppProcessingJob,
    AppProcessingJobList,
    AppProcessingMergeCandidatesRequest,
    AppProcessingStatus,
    AppProcessingUsage,
    AppUsageBatch,
    AppWriteResult,
    OrgAuditListResponse,
    UpdateAppProcessingConfigRequest,
)
from .admin_auth_projects import (
    AppRealtimeGrant,
    AppRealtimeGrantRequest,
    AppRealtimePublishBatch,
    AppRealtimePublishResult,
    AppRealtimeStatus,
)
from .app_files import FilesClient
from .app_notifications import AppNotificationsClient
from .app_processing import (
    PROCESSING_MERGE_KEEP_USER_EDITS,
    ProcessingMergeResult,
    ProcessingMergeStrategy,
    three_way_merge,
)
from .application_token_verifier import (
    DEFAULT_APPLICATION_KEYS_INTERVAL_SECONDS,
    DEFAULT_APPLICATION_TOKEN_LEEWAY_SECONDS,
    ApplicationTokenVerifier,
    ApplicationTokenVerifierConfig,
    JWKSFetcher,
)

if TYPE_CHECKING:
    from .client import CustdClient

__all__ = [
    "AppApiKeysClient",
    "AppAuditClient",
    "AppAuthorityClient",
    "AppClient",
    "AppEntitlementsClient",
    "AppFeatureFlagsClient",
    "AppImportsClient",
    "AppInboxClient",
    "AppJobsClient",
    "AppPdfClient",
    "AppProcessingClient",
    "AppRealtimeClient",
    "AppSearchClient",
    "AppTeamsClient",
    "AppUsageClient",
    "AppWebhooksClient",
    "ApplicationAuthorityDecision",
    "ApplicationAuthorityRequest",
]


@dataclass(frozen=True, slots=True)
class ApplicationAuthorityRequest:
    """Asks Custd about one application access token (never logged)."""

    access_token: str = field(repr=False)


@dataclass(frozen=True, slots=True)
class ApplicationAuthorityDecision:
    """Online authority decision from ``POST /oauth/authority-check``."""

    authorized: bool
    reason: str


class AppRealtimeClient:
    """Live channel updates and short-lived listen-only grants for an application."""

    def __init__(self, client: CustdClient) -> None:
        self._client = client

    def publish_changes(
        self,
        slug: str,
        batch: AppRealtimePublishBatch,
        options: AdminRequestOptions | None = None,
        *,
        timeout: float | None = None,
    ) -> AppRealtimePublishResult:
        """Publish channel revision changes for the app."""
        return self._client.admin.auth_projects.publish_app_realtime_changes(
            slug, batch, options=options, timeout=timeout
        )

    def create_grant(
        self,
        slug: str,
        request: AppRealtimeGrantRequest,
        options: AdminRequestOptions | None = None,
    ) -> AppRealtimeGrant:
        """Mint a short-lived listen-only grant for up to 16 channels."""
        return self._client.admin.auth_projects.create_app_realtime_grant(slug, request, options=options)

    def get_status(
        self,
        slug: str,
        options: AdminRequestOptions | None = None,
    ) -> AppRealtimeStatus:
        """Read visible realtime live-update state for the app."""
        return self._client.admin.auth_projects.get_app_realtime_status(slug, options=options)


class AppProcessingClient:
    """Asset processing jobs, config, usage, and deterministic three-way merge."""

    def __init__(self, client: CustdClient) -> None:
        self._client = client

    def merge_candidates(
        self,
        slug: str,
        request: AppProcessingMergeCandidatesRequest,
        options: AdminRequestOptions | None = None,
    ) -> AppProcessingJob:
        return self._client.admin.auth_projects.merge_app_processing_candidates(slug, request, options=options)

    def get_config(self, slug: str, options: AdminRequestOptions | None = None) -> AppProcessingConfig:
        return self._client.admin.auth_projects.get_app_processing_config(slug, options=options)

    def update_config(
        self,
        slug: str,
        request: UpdateAppProcessingConfigRequest,
        options: AdminRequestOptions | None = None,
    ) -> AppProcessingConfig:
        return self._client.admin.auth_projects.update_app_processing_config(slug, request, options=options)

    def create_job(
        self,
        slug: str,
        request: AppProcessingCreateJobRequest,
        options: AdminRequestOptions | None = None,
    ) -> AppProcessingJob:
        return self._client.admin.auth_projects.create_app_processing_job(slug, request, options=options)

    def list_jobs(
        self,
        slug: str,
        organisation_id: str,
        options: AdminRequestOptions | None = None,
        *,
        limit: int | None = None,
        offset: int | None = None,
    ) -> AppProcessingJobList:
        return self._client.admin.auth_projects.list_app_processing_jobs(
            slug, organisation_id, options=options, limit=limit, offset=offset
        )

    def get_job(
        self,
        slug: str,
        job_id: str,
        organisation_id: str,
        options: AdminRequestOptions | None = None,
    ) -> AppProcessingJob:
        return self._client.admin.auth_projects.get_app_processing_job(slug, job_id, organisation_id, options=options)

    def get_status(self, slug: str, options: AdminRequestOptions | None = None) -> AppProcessingStatus:
        return self._client.admin.auth_projects.get_app_processing_status(slug, options=options)

    def get_usage(
        self,
        slug: str,
        *,
        month: str | None = None,
        organisation_id: str | None = None,
        options: AdminRequestOptions | None = None,
    ) -> AppProcessingUsage:
        return self._client.admin.auth_projects.get_app_processing_usage(
            slug, month=month, organisation_id=organisation_id, options=options
        )

    def three_way_merge(
        self,
        base: str,
        user_edited: str,
        new_result: str,
        strategy: ProcessingMergeStrategy = PROCESSING_MERGE_KEEP_USER_EDITS,
    ) -> ProcessingMergeResult:
        return three_way_merge(base, user_edited, new_result, strategy)


class AppAuditClient:
    """Record application audit events."""

    def __init__(self, client: CustdClient, environment_id: str = "") -> None:
        self._client = client
        self._environment_id = environment_id

    def record_events(self, slug: str, batch: AppAuditEventBatch) -> AppWriteResult:
        """Record an app's audit events by app slug."""
        return self._client.admin.auth_projects.record_app_audit_events(slug, batch)

    def record_environment_events(
        self, batch: AppAuditEventBatch, *, environment_id: str | None = None
    ) -> AppWriteResult:
        """Record audit events for the configured or explicit environment ID."""
        env_id = (environment_id if environment_id is not None else self._environment_id).strip()
        if not env_id:
            raise ValueError("custd: environment_id is required for environment audit events")
        return self._client.admin.auth_projects.record_environment_audit_events(env_id, batch)

    def list_org_events(
        self,
        organisation_id: str,
        *,
        actor_subject: str | None = None,
        action: str | None = None,
        resource_type: str | None = None,
        limit: int | None = None,
        options: AdminRequestOptions | None = None,
    ) -> OrgAuditListResponse:
        """List organisation-scoped audit events for the configured environment."""
        env_id = self._environment_id.strip()
        if not env_id:
            raise ValueError("custd: environment_id is required for org audit events")
        return self._client.admin.auth_projects.list_environment_org_audit_events(
            env_id,
            organisation_id,
            options=options,
            actor_subject=actor_subject,
            action=action,
            resource_type=resource_type,
            limit=limit,
        )


class AppUsageClient:
    """Record application usage facts."""

    def __init__(self, client: CustdClient, environment_id: str = "") -> None:
        self._client = client
        self._environment_id = environment_id

    def record(self, slug: str, batch: AppUsageBatch) -> AppWriteResult:
        """Record an app's usage batch by app slug."""
        return self._client.admin.auth_projects.record_app_usage(slug, batch)

    def record_environment(self, batch: AppUsageBatch, *, environment_id: str | None = None) -> AppWriteResult:
        """Record usage facts for the configured or explicit environment ID."""
        env_id = (environment_id if environment_id is not None else self._environment_id).strip()
        if not env_id:
            raise ValueError("custd: environment_id is required for environment usage")
        return self._client.admin.auth_projects.record_environment_usage(env_id, batch)


class AppAuthorityClient:
    """Online authority checks for application access tokens and principals."""

    def __init__(self, client: CustdClient, environment_id: str = "") -> None:
        self._client = client
        self._environment_id = environment_id

    def check_token(self, request: ApplicationAuthorityRequest) -> ApplicationAuthorityDecision:
        """Read current authority for one application access token via ``POST /oauth/authority-check``."""
        return self._client.check_application_authority(request)

    def check_principal(self, slug: str, request: AppPrincipalAuthorityRequest) -> AppPrincipalAuthorityDecision:
        """Check a principal's authority for an app using the server credential."""
        return self._client.admin.auth_projects.check_app_principal_authority(slug, request)

    def check_environment_principal(
        self, request: AppPrincipalAuthorityRequest, *, environment_id: str | None = None
    ) -> AppPrincipalAuthorityDecision:
        """Check a principal's authority for the configured or explicit environment ID."""
        env_id = (environment_id if environment_id is not None else self._environment_id).strip()
        if not env_id:
            raise ValueError("custd: environment_id is required for environment principal authority check")
        return self._client.admin.auth_projects.check_environment_principal_authority(env_id, request)


class AppClient:
    """Single entry point for an application server's Custd capabilities."""

    def __init__(
        self,
        client: CustdClient,
        *,
        environment_id: str = "",
        issuer: str = "",
        application_audience: str = "",
        application_native_audience: str = "",
        jwks_url: str = "",
        jwks_fetcher: JWKSFetcher | None = None,
    ) -> None:
        self._client = client
        self.environment_id = environment_id.strip()
        self.issuer = issuer.strip()
        self.application_audience = application_audience.strip()
        self.application_native_audience = application_native_audience.strip()
        self.jwks_url = jwks_url.strip()
        self._jwks_fetcher = jwks_fetcher
        self.files: FilesClient = client.files
        self.notifications: AppNotificationsClient = client.app_notifications
        self.realtime = AppRealtimeClient(client)
        self.processing = AppProcessingClient(client)
        self.audit = AppAuditClient(client, self.environment_id)
        self.usage = AppUsageClient(client, self.environment_id)
        self.authority = AppAuthorityClient(client, self.environment_id)
        self.teams = AppTeamsClient(client, self.environment_id)
        self.api_keys = AppApiKeysClient(client, self.environment_id)
        self.entitlements = AppEntitlementsClient(client, self.environment_id)
        self.feature_flags = AppFeatureFlagsClient(client, self.environment_id)
        self.inbox = AppInboxClient(client, self.environment_id)
        self.webhooks = AppWebhooksClient(client, self.environment_id)
        self.jobs = AppJobsClient(client, self.environment_id)
        self.search = AppSearchClient(client, self.environment_id)
        self.imports = AppImportsClient(client, self.environment_id)
        self.pdf = AppPdfClient(client, self.environment_id)

    def verifier(
        self,
        *,
        issuer: str | None = None,
        audience: str | None = None,
        environment_id: str | None = None,
        jwks_url: str | None = None,
        key_refresh_interval: float = DEFAULT_APPLICATION_KEYS_INTERVAL_SECONDS,
        leeway: float = DEFAULT_APPLICATION_TOKEN_LEEWAY_SECONDS,
        jwks_fetcher: JWKSFetcher | None = None,
        now: Callable[[], float] | None = None,
    ) -> ApplicationTokenVerifier:
        """Build an :class:`ApplicationTokenVerifier` from this client's configured environment."""
        resolved_issuer = (issuer if issuer is not None else self.issuer).strip()
        resolved_audience = (audience if audience is not None else self.application_audience).strip()
        resolved_env_id = (environment_id if environment_id is not None else self.environment_id).strip()
        missing = [
            name
            for name, value in (
                ("issuer", resolved_issuer),
                ("audience", resolved_audience),
                ("environment_id", resolved_env_id),
            )
            if not value
        ]
        if missing:
            raise ValueError(f"custd: application token verifier requires {', '.join(missing)}")
        return ApplicationTokenVerifier(
            ApplicationTokenVerifierConfig(
                issuer=resolved_issuer,
                audience=resolved_audience,
                environment_id=resolved_env_id,
                jwks_url=(jwks_url if jwks_url is not None else self.jwks_url) or None,
                key_refresh_interval=key_refresh_interval,
                leeway=leeway,
                jwks_fetcher=jwks_fetcher if jwks_fetcher is not None else self._jwks_fetcher,
                now=now,
            )
        )

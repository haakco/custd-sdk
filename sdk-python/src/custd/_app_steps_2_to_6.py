"""Ergonomic Steps 2–6 sub-clients exposed on :class:`AppClient`."""

from __future__ import annotations

import threading
import time
from collections.abc import Callable
from dataclasses import dataclass
from typing import TYPE_CHECKING

from ._wire import AdminRequestOptions
from .admin_auth_project_calls import (
    AppPlan,
    AppPlanListResponse,
    CommitCSVImportRequest,
    CommitResult,
    CreateCSVImportRequest,
    CreatedKeyResponse,
    CreateKeyRequest,
    EntitlementCheckRequest,
    EntitlementCheckResponse,
    FeatureFlag,
    FeatureFlagListResponse,
    ImportDetail,
    ImportSummary,
    IndexSearchDocumentsRequest,
    IndexSearchDocumentsResponse,
    KeyListResponse,
    ListPDFTemplatesResponse,
    OrgFeatureFlagsResponse,
    OrgInvitationCreated,
    OrgInvitationCreateRequest,
    OrgMemberListResponse,
    OrgMemberRolesResponse,
    OrgMemberRolesUpdateRequest,
    OrgPlanView,
    PatchCSVRowsRequest,
    PrincipalOrganisationsResponse,
    PublishPDFTemplateRequest,
    QueryResult,
    RenderPDFRequest,
    RenderPDFResponse,
    SearchQueryRequest,
    TemplateRecord,
    UndoResult,
    UpdateCSVMappingRequest,
    UpsertFeatureFlagRequest,
    UpsertOrgPlanRequest,
    UpsertPlanRequest,
    VerifyKeyResponse,
)
from .admin_auth_projects import ProcessingCSVExportRequest, ProcessingCSVExportResult
from .app_notifications import (
    CreateWebhookRequest,
    CreateWebhookResponse,
    DurableJob,
    EmitWebhookRequest,
    EmitWebhookResponse,
    EnqueueJobRequest,
    InboxResponse,
    ListDeliveriesResponse,
    ListDurableJobsStatus,
    ListJobsResponse,
    ListWebhooksResponse,
    MarkAllReadRequest,
    MarkAllReadResult,
    MarkReadResult,
    NotificationPreferences,
    NotifyRequest,
    NotifyResult,
    RotateSigningSecretRequest,
    SigningSecretResponse,
    UpdatePreferencesRequest,
    UpdateWebhookRequest,
    UpdateWebhookResponse,
    WebhookDelivery,
)
from .errors import RequestError, ValidationError

if TYPE_CHECKING:
    from .client import CustdClient


def _require_env(environment_id: str, operation: str) -> str:
    env_id = environment_id.strip()
    if not env_id:
        raise ValueError(f"custd: environment_id is required for {operation}")
    return env_id


class AppTeamsClient:
    """Organisation members, invitations, roles, and principal memberships."""

    def __init__(self, client: CustdClient, environment_id: str = "") -> None:
        self._client = client
        self._environment_id = environment_id

    def list_members(self, organisation_id: str, options: AdminRequestOptions | None = None) -> OrgMemberListResponse:
        return self._client.admin.auth_projects.list_environment_org_members(
            _require_env(self._environment_id, "teams.list_members"), organisation_id, options=options
        )

    def create_invitation(
        self,
        organisation_id: str,
        request: OrgInvitationCreateRequest,
        options: AdminRequestOptions | None = None,
    ) -> OrgInvitationCreated:
        return self._client.admin.auth_projects.create_environment_org_invitation(
            _require_env(self._environment_id, "teams.create_invitation"), organisation_id, request, options=options
        )

    def revoke_invitation(
        self,
        organisation_id: str,
        invitation_id: str,
        *,
        actor_subject: str,
        options: AdminRequestOptions | None = None,
    ) -> None:
        """Withdraws an invitation for the signed-in person: Custd refuses a server that names nobody."""
        self._client.admin.auth_projects.revoke_environment_org_invitation(
            _require_env(self._environment_id, "teams.revoke_invitation"),
            organisation_id,
            invitation_id,
            options=options,
            actor_subject=actor_subject,
        )

    def update_member_roles(
        self,
        organisation_id: str,
        membership_id: str,
        request: OrgMemberRolesUpdateRequest,
        options: AdminRequestOptions | None = None,
    ) -> OrgMemberRolesResponse:
        return self._client.admin.auth_projects.update_environment_org_member_roles(
            _require_env(self._environment_id, "teams.update_member_roles"),
            organisation_id,
            membership_id,
            request,
            options=options,
        )

    def remove_member(
        self,
        organisation_id: str,
        membership_id: str,
        *,
        actor_subject: str,
        options: AdminRequestOptions | None = None,
    ) -> None:
        """Removes a member for the signed-in person: Custd refuses a server that names nobody."""
        self._client.admin.auth_projects.remove_environment_org_member(
            _require_env(self._environment_id, "teams.remove_member"),
            organisation_id,
            membership_id,
            options=options,
            actor_subject=actor_subject,
        )

    def list_principal_organisations(
        self, subject: str, options: AdminRequestOptions | None = None
    ) -> PrincipalOrganisationsResponse:
        return self._client.admin.auth_projects.list_environment_principal_organisations(
            _require_env(self._environment_id, "teams.list_principal_organisations"), subject, options=options
        )


class AppApiKeysClient:
    """Customer API keys for organisations."""

    def __init__(self, client: CustdClient, environment_id: str = "") -> None:
        self._client = client
        self._environment_id = environment_id

    def create(
        self, organisation_id: str, request: CreateKeyRequest, options: AdminRequestOptions | None = None
    ) -> CreatedKeyResponse:
        return self._client.admin.auth_projects.create_environment_org_api_key(
            _require_env(self._environment_id, "api_keys.create"), organisation_id, request, options=options
        )

    def list(self, organisation_id: str, options: AdminRequestOptions | None = None) -> KeyListResponse:
        return self._client.admin.auth_projects.list_environment_org_api_keys(
            _require_env(self._environment_id, "api_keys.list"), organisation_id, options=options
        )

    def revoke(
        self,
        organisation_id: str,
        key_id: str,
        *,
        actor_subject: str,
        options: AdminRequestOptions | None = None,
    ) -> None:
        """Revokes a key for the signed-in person: Custd refuses a server that names nobody."""
        self._client.admin.auth_projects.revoke_environment_org_api_key(
            _require_env(self._environment_id, "api_keys.revoke"),
            organisation_id,
            key_id,
            options=options,
            actor_subject=actor_subject,
        )

    def verify(self, raw_key: str, options: AdminRequestOptions | None = None) -> VerifyKeyResponse:
        return self._client.admin.auth_projects.verify_environment_api_key(
            _require_env(self._environment_id, "api_keys.verify"), {"key": raw_key}, options=options
        )


_MAX_CACHED_ENTITLEMENTS = 10_000


@dataclass(frozen=True, slots=True)
class _EntitlementCacheEntry:
    response: EntitlementCheckResponse
    expires_at: float


def _is_transient_entitlement_error(exc: Exception) -> bool:
    if isinstance(exc, (ValueError, ValidationError)):
        return False
    if isinstance(exc, RequestError):
        return exc.unavailable
    return True


class AppEntitlementsClient:
    """Plans, organisation plan assignments, and cached entitlement checks."""

    def __init__(
        self,
        client: CustdClient,
        environment_id: str = "",
        *,
        now: Callable[[], float] | None = None,
    ) -> None:
        self._client = client
        self._environment_id = environment_id
        self._now = now or time.monotonic
        self._lock = threading.Lock()
        self._cache: dict[str, _EntitlementCacheEntry] = {}

    def list_plans(self, options: AdminRequestOptions | None = None) -> AppPlanListResponse:
        return self._client.admin.auth_projects.list_environment_plans(
            _require_env(self._environment_id, "entitlements.list_plans"), options=options
        )

    def upsert_plan(
        self, plan_key: str, request: UpsertPlanRequest, options: AdminRequestOptions | None = None
    ) -> AppPlan:
        return self._client.admin.auth_projects.upsert_environment_plan(
            _require_env(self._environment_id, "entitlements.upsert_plan"), plan_key, request, options=options
        )

    def delete_plan(self, plan_key: str, options: AdminRequestOptions | None = None) -> None:
        self._client.admin.auth_projects.delete_environment_plan(
            _require_env(self._environment_id, "entitlements.delete_plan"), plan_key, options=options
        )

    def get_org_plan(self, organisation_id: str, options: AdminRequestOptions | None = None) -> OrgPlanView:
        return self._client.admin.auth_projects.get_environment_org_plan(
            _require_env(self._environment_id, "entitlements.get_org_plan"), organisation_id, options=options
        )

    def upsert_org_plan(
        self,
        organisation_id: str,
        request: UpsertOrgPlanRequest,
        options: AdminRequestOptions | None = None,
    ) -> OrgPlanView:
        return self._client.admin.auth_projects.upsert_environment_org_plan(
            _require_env(self._environment_id, "entitlements.upsert_org_plan"),
            organisation_id,
            request,
            options=options,
        )

    def check(
        self,
        organisation_id: str,
        request: EntitlementCheckRequest,
        options: AdminRequestOptions | None = None,
    ) -> EntitlementCheckResponse:
        return self._client.admin.auth_projects.check_environment_org_entitlement(
            _require_env(self._environment_id, "entitlements.check"), organisation_id, request, options=options
        )

    def check_cached(
        self,
        organisation_id: str,
        request: EntitlementCheckRequest,
        options: AdminRequestOptions | None = None,
    ) -> EntitlementCheckResponse:
        """Cached entitlement check honoring ``cacheTtlSeconds``.

        On non-429 4xx HTTP errors (for example 401/403 revoked keys) or local validation errors,
        never serves cached data and raises immediately. On transient availability failures
        (network errors, timeouts, HTTP 429 or 5xx), returns a previously cached allow with
        ``reason="stale_cache_unavailable"``. Without one it raises: an expired denial says nothing
        about now. The cache holds at most 10,000 decisions.
        """
        _require_env(self._environment_id, "entitlements.check")
        key = "|".join(
            [
                self._environment_id,
                organisation_id,
                str(request.get("feature", "")),
                str(request.get("limitKey", "")),
                str(request.get("currentUsage", "")),
                str(request.get("writeOperation", "")),
            ]
        )
        now = self._now()
        with self._lock:
            cached = self._cache.get(key)
        if cached is not None and now < cached.expires_at:
            return cached.response
        try:
            response = self.check(organisation_id, request, options=options)
        except Exception as exc:
            if not _is_transient_entitlement_error(exc):
                with self._lock:
                    self._cache.pop(key, None)
                raise
            if cached is not None and cached.response["allowed"]:
                return {**cached.response, "reason": "stale_cache_unavailable"}
            raise
        ttl = int(response.get("cacheTtlSeconds", 0))
        if ttl > 0:
            self._remember(key, _EntitlementCacheEntry(response=response, expires_at=now + ttl), now)
        return response

    def _remember(self, key: str, entry: _EntitlementCacheEntry, now: float) -> None:
        """Make room by dropping expired decisions, then the oldest one."""
        with self._lock:
            self._cache.pop(key, None)
            if len(self._cache) >= _MAX_CACHED_ENTITLEMENTS:
                self._cache = {k: v for k, v in self._cache.items() if now < v.expires_at}
            if len(self._cache) >= _MAX_CACHED_ENTITLEMENTS:
                del self._cache[next(iter(self._cache))]
            self._cache[key] = entry

    def may(self, organisation_id: str, feature: str, options: AdminRequestOptions | None = None) -> bool:
        """Return whether an organisation is entitled to ``feature`` using :meth:`check_cached`."""
        return bool(self.check_cached(organisation_id, {"feature": feature}, options=options)["allowed"])

    def clear_cache(self) -> None:
        with self._lock:
            self._cache.clear()


class AppFeatureFlagsClient:
    """Environment feature flags and per-organisation evaluation."""

    def __init__(self, client: CustdClient, environment_id: str = "") -> None:
        self._client = client
        self._environment_id = environment_id

    def list(self, options: AdminRequestOptions | None = None) -> FeatureFlagListResponse:
        return self._client.admin.auth_projects.list_environment_feature_flags(
            _require_env(self._environment_id, "feature_flags.list"), options=options
        )

    def upsert(
        self, flag_key: str, request: UpsertFeatureFlagRequest, options: AdminRequestOptions | None = None
    ) -> FeatureFlag:
        return self._client.admin.auth_projects.upsert_environment_feature_flag(
            _require_env(self._environment_id, "feature_flags.upsert"), flag_key, request, options=options
        )

    def delete(self, flag_key: str, options: AdminRequestOptions | None = None) -> None:
        self._client.admin.auth_projects.delete_environment_feature_flag(
            _require_env(self._environment_id, "feature_flags.delete"), flag_key, options=options
        )

    def list_for_org(self, organisation_id: str, options: AdminRequestOptions | None = None) -> OrgFeatureFlagsResponse:
        return self._client.admin.auth_projects.list_environment_org_feature_flags(
            _require_env(self._environment_id, "feature_flags.list_for_org"), organisation_id, options=options
        )

    def is_enabled(
        self,
        organisation_id: str,
        flag_key: str,
        default: bool = False,
        options: AdminRequestOptions | None = None,
    ) -> bool:
        res = self.list_for_org(organisation_id, options=options)
        for flag in res["flags"]:
            if flag["flagKey"] == flag_key:
                return bool(flag["enabled"])
        return default


class AppInboxClient:
    """Unified notification centre dispatch, in-app inbox, and preferences."""

    def __init__(self, client: CustdClient, environment_id: str = "") -> None:
        self._client = client
        self._environment_id = environment_id

    def notify(self, request: NotifyRequest, options: AdminRequestOptions | None = None) -> NotifyResult:
        return self._client.app_notifications.notify_recipient(
            _require_env(self._environment_id, "inbox.notify"), request, options=options
        )

    def list(
        self,
        recipient_subject: str,
        *,
        organisation_id: str | None = None,
        unread_only: bool | None = None,
        limit: int | None = None,
        options: AdminRequestOptions | None = None,
    ) -> InboxResponse:
        return self._client.app_notifications.list_recipient_inbox(
            _require_env(self._environment_id, "inbox.list"),
            recipient_subject,
            options=options,
            organisation_id=organisation_id,
            unread_only=unread_only,
            limit=limit,
        )

    def mark_read(
        self,
        recipient_subject: str,
        notification_id: str,
        options: AdminRequestOptions | None = None,
    ) -> MarkReadResult:
        return self._client.app_notifications.mark_inbox_notification_read(
            _require_env(self._environment_id, "inbox.mark_read"),
            recipient_subject,
            notification_id,
            options=options,
        )

    def mark_all_read(
        self,
        recipient_subject: str,
        request: MarkAllReadRequest | None = None,
        *,
        organisation_id: str | None = None,
        options: AdminRequestOptions | None = None,
    ) -> MarkAllReadResult:
        return self._client.app_notifications.mark_all_inbox_notifications_read(
            _require_env(self._environment_id, "inbox.mark_all_read"),
            recipient_subject,
            request or {},
            options=options,
            organisation_id=organisation_id,
        )

    def get_preferences(
        self, recipient_subject: str, options: AdminRequestOptions | None = None
    ) -> NotificationPreferences:
        return self._client.app_notifications.get_notification_preferences(
            _require_env(self._environment_id, "inbox.get_preferences"), recipient_subject, options=options
        )

    def update_preferences(
        self,
        recipient_subject: str,
        request: UpdatePreferencesRequest,
        options: AdminRequestOptions | None = None,
    ) -> NotificationPreferences:
        return self._client.app_notifications.update_notification_preferences(
            _require_env(self._environment_id, "inbox.update_preferences"),
            recipient_subject,
            request,
            options=options,
        )


class AppWebhooksClient:
    """Customer outbound webhooks and delivery replay."""

    def __init__(self, client: CustdClient, environment_id: str = "") -> None:
        self._client = client
        self._environment_id = environment_id

    def create(
        self, organisation_id: str, request: CreateWebhookRequest, options: AdminRequestOptions | None = None
    ) -> CreateWebhookResponse:
        return self._client.app_notifications.create_customer_webhook(
            _require_env(self._environment_id, "webhooks.create"), organisation_id, request, options=options
        )

    def list(self, organisation_id: str, options: AdminRequestOptions | None = None) -> ListWebhooksResponse:
        return self._client.app_notifications.list_customer_webhooks(
            _require_env(self._environment_id, "webhooks.list"), organisation_id, options=options
        )

    def update(
        self,
        organisation_id: str,
        webhook_id: str,
        request: UpdateWebhookRequest,
        options: AdminRequestOptions | None = None,
    ) -> UpdateWebhookResponse:
        return self._client.app_notifications.update_customer_webhook(
            _require_env(self._environment_id, "webhooks.update"),
            organisation_id,
            webhook_id,
            request,
            options=options,
        )

    def delete(self, organisation_id: str, webhook_id: str, options: AdminRequestOptions | None = None) -> None:
        self._client.app_notifications.delete_customer_webhook(
            _require_env(self._environment_id, "webhooks.delete"), organisation_id, webhook_id, options=options
        )

    def emit(
        self, organisation_id: str, request: EmitWebhookRequest, options: AdminRequestOptions | None = None
    ) -> EmitWebhookResponse:
        return self._client.app_notifications.emit_customer_webhook_event(
            _require_env(self._environment_id, "webhooks.emit"), organisation_id, request, options=options
        )

    def list_deliveries(
        self,
        organisation_id: str,
        webhook_id: str,
        *,
        limit: int | None = None,
        options: AdminRequestOptions | None = None,
    ) -> ListDeliveriesResponse:
        return self._client.app_notifications.list_customer_webhook_deliveries(
            _require_env(self._environment_id, "webhooks.list_deliveries"),
            organisation_id,
            webhook_id,
            options=options,
            limit=limit,
        )

    def replay_delivery(
        self, organisation_id: str, delivery_id: str, options: AdminRequestOptions | None = None
    ) -> WebhookDelivery:
        return self._client.app_notifications.replay_customer_webhook_delivery(
            _require_env(self._environment_id, "webhooks.replay_delivery"),
            organisation_id,
            delivery_id,
            options=options,
        )


class AppJobsClient:
    """Durable background jobs."""

    def __init__(self, client: CustdClient, environment_id: str = "") -> None:
        self._client = client
        self._environment_id = environment_id

    def enqueue(self, request: EnqueueJobRequest, options: AdminRequestOptions | None = None) -> DurableJob:
        return self._client.app_notifications.enqueue_durable_job(
            _require_env(self._environment_id, "jobs.enqueue"), request, options=options
        )

    def list(
        self,
        *,
        status: ListDurableJobsStatus | None = None,
        organisation_id: str | None = None,
        job_key: str | None = None,
        limit: int | None = None,
        options: AdminRequestOptions | None = None,
    ) -> ListJobsResponse:
        return self._client.app_notifications.list_durable_jobs(
            _require_env(self._environment_id, "jobs.list"),
            options=options,
            status=status,
            organisation_id=organisation_id,
            job_key=job_key,
            limit=limit,
        )

    def get(self, job_id: str, options: AdminRequestOptions | None = None) -> DurableJob:
        return self._client.app_notifications.get_durable_job(
            _require_env(self._environment_id, "jobs.get"), job_id, options=options
        )

    def cancel(self, job_id: str, options: AdminRequestOptions | None = None) -> DurableJob:
        return self._client.app_notifications.cancel_durable_job(
            _require_env(self._environment_id, "jobs.cancel"), job_id, options=options
        )

    def retry(self, job_id: str, options: AdminRequestOptions | None = None) -> DurableJob:
        return self._client.app_notifications.retry_durable_job(
            _require_env(self._environment_id, "jobs.retry"), job_id, options=options
        )

    def signing_secret(self, options: AdminRequestOptions | None = None) -> SigningSecretResponse:
        """The secret that signs X-Custd-Job-Signature. Keep it on your server."""
        return self._client.app_notifications.get_durable_job_signing_secret(
            _require_env(self._environment_id, "jobs.signing_secret"), options=options
        )

    def rotate_signing_secret(
        self,
        request: RotateSigningSecretRequest | None = None,
        options: AdminRequestOptions | None = None,
    ) -> SigningSecretResponse:
        """Replace the signing secret.

        The old one keeps signing X-Custd-Job-Signature-Previous for 24 hours, and rotating again in that time is
        refused (409) unless ``force`` or ``revokePrevious`` is set.
        """
        return self._client.app_notifications.rotate_durable_job_signing_secret(
            _require_env(self._environment_id, "jobs.rotate_signing_secret"), request, options=options
        )


class AppSearchClient:
    """Permission-filtered org-scoped full-text search."""

    def __init__(self, client: CustdClient, environment_id: str = "") -> None:
        self._client = client
        self._environment_id = environment_id

    def index_documents(
        self,
        organisation_id: str,
        request: IndexSearchDocumentsRequest,
        options: AdminRequestOptions | None = None,
    ) -> IndexSearchDocumentsResponse:
        return self._client.admin.auth_projects.index_processing_search_documents(
            _require_env(self._environment_id, "search.index_documents"), organisation_id, request, options=options
        )

    def delete_document(self, organisation_id: str, doc_id: str, options: AdminRequestOptions | None = None) -> None:
        self._client.admin.auth_projects.delete_processing_search_document(
            _require_env(self._environment_id, "search.delete_document"), organisation_id, doc_id, options=options
        )

    def query(
        self, organisation_id: str, request: SearchQueryRequest, options: AdminRequestOptions | None = None
    ) -> QueryResult:
        return self._client.admin.auth_projects.query_processing_search(
            _require_env(self._environment_id, "search.query"), organisation_id, request, options=options
        )


class AppImportsClient:
    """CSV import staging, mapping, patching, commit/undo, and formula-safe export."""

    def __init__(self, client: CustdClient, environment_id: str = "") -> None:
        self._client = client
        self._environment_id = environment_id

    def create(
        self, organisation_id: str, request: CreateCSVImportRequest, options: AdminRequestOptions | None = None
    ) -> ImportDetail:
        return self._client.admin.auth_projects.create_processing_csv_import(
            _require_env(self._environment_id, "imports.create"), organisation_id, request, options=options
        )

    def get(
        self,
        organisation_id: str,
        import_id: str,
        *,
        limit: int | None = None,
        offset: int | None = None,
        only_errors: bool | None = None,
        options: AdminRequestOptions | None = None,
    ) -> ImportDetail:
        return self._client.admin.auth_projects.get_processing_csv_import(
            _require_env(self._environment_id, "imports.get"),
            organisation_id,
            import_id,
            options=options,
            limit=limit,
            offset=offset,
            only_errors=only_errors,
        )

    def update_mapping(
        self,
        organisation_id: str,
        import_id: str,
        request: UpdateCSVMappingRequest,
        options: AdminRequestOptions | None = None,
    ) -> ImportSummary:
        return self._client.admin.auth_projects.update_processing_csv_import_mapping(
            _require_env(self._environment_id, "imports.update_mapping"),
            organisation_id,
            import_id,
            request,
            options=options,
        )

    def patch_rows(
        self,
        organisation_id: str,
        import_id: str,
        request: PatchCSVRowsRequest,
        options: AdminRequestOptions | None = None,
    ) -> ImportSummary:
        return self._client.admin.auth_projects.patch_processing_csv_import_rows(
            _require_env(self._environment_id, "imports.patch_rows"),
            organisation_id,
            import_id,
            request,
            options=options,
        )

    def commit(
        self,
        organisation_id: str,
        import_id: str,
        request: CommitCSVImportRequest | None = None,
        options: AdminRequestOptions | None = None,
    ) -> CommitResult:
        return self._client.admin.auth_projects.commit_processing_csv_import(
            _require_env(self._environment_id, "imports.commit"),
            organisation_id,
            import_id,
            request or {},
            options=options,
        )

    def undo(self, organisation_id: str, import_id: str, options: AdminRequestOptions | None = None) -> UndoResult:
        return self._client.admin.auth_projects.undo_processing_csv_import(
            _require_env(self._environment_id, "imports.undo"), organisation_id, import_id, options=options
        )

    def export_csv(
        self,
        organisation_id: str,
        request: ProcessingCSVExportRequest,
        options: AdminRequestOptions | None = None,
    ) -> ProcessingCSVExportResult:
        return self._client.admin.auth_projects.export_processing_csv(
            _require_env(self._environment_id, "imports.export_csv"), organisation_id, request, options=options
        )


class AppPdfClient:
    """Versioned HTML-to-PDF templates and rendering."""

    def __init__(self, client: CustdClient, environment_id: str = "") -> None:
        self._client = client
        self._environment_id = environment_id

    def publish_template(
        self, request: PublishPDFTemplateRequest, options: AdminRequestOptions | None = None
    ) -> TemplateRecord:
        return self._client.admin.auth_projects.publish_processing_pdf_template(
            _require_env(self._environment_id, "pdf.publish_template"), request, options=options
        )

    def list_templates(
        self, *, template_key: str | None = None, options: AdminRequestOptions | None = None
    ) -> ListPDFTemplatesResponse:
        return self._client.admin.auth_projects.list_processing_pdf_templates(
            _require_env(self._environment_id, "pdf.list_templates"), options=options, template_key=template_key
        )

    def render(self, request: RenderPDFRequest, options: AdminRequestOptions | None = None) -> RenderPDFResponse:
        return self._client.admin.auth_projects.render_processing_pdf(
            _require_env(self._environment_id, "pdf.render"), request, options=options
        )

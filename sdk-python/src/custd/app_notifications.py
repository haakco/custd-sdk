"""App-scoped transactional email/SMS templates, SMS provider settings, and delivery tracking.

Every route lives at ``/v1/app-notifications/{slug}/*`` on the server root (never under ``/api/v1``).
"""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any, NotRequired, TypedDict

from ._wire import answer as _wire_answer
from ._wire import decode as _wire_decode
from ._wire import query_string as _wire_query_string
from .admin_notification_webhooks import NotificationDeliveryAttempt
from .client import AdminClient, AdminRequestOptions, quote_path

REDACTED_VALUE = "[REDACTED]"


class CreateAppNotificationTemplateRequest(TypedDict):
    """Create an immutable version of an app notification template."""

    templateKey: str
    channel: str
    bodyTemplate: str
    declaredVariables: list[str]
    subjectTemplate: NotRequired[str]
    htmlTemplate: NotRequired[str]


class AppNotificationTemplate(TypedDict):
    """One immutable app notification template version."""

    id: str
    appSlug: str
    projectId: str
    environmentId: str
    templateKey: str
    version: int
    channel: str
    bodyTemplate: str
    declaredVariables: list[str]
    digestSha256: str
    createdAt: str
    subjectTemplate: NotRequired[str]
    htmlTemplate: NotRequired[str]


class AppNotificationTemplateList(TypedDict):
    """Templates registered for one app."""

    templates: list[AppNotificationTemplate]


class PreviewAppNotificationTemplateRequest(TypedDict):
    """Render an app notification template with sample variables."""

    templateKey: NotRequired[str]
    version: NotRequired[int]
    variables: NotRequired[dict[str, Any]]


class RenderedAppNotificationTemplate(TypedDict):
    """Rendered output of an app notification template preview."""

    channel: str
    text: str
    subject: NotRequired[str]
    html: NotRequired[str]


class UpsertAppSMSProviderRequest(TypedDict):
    """Configure or update an app's SMS provider settings."""

    providerSlug: str
    secretId: str
    apiBaseUrl: NotRequired[str]
    senderId: NotRequired[str]
    rateLimitPerMinute: NotRequired[int]
    dailyCap: NotRequired[int]
    enabled: NotRequired[bool]
    rotateCallback: NotRequired[bool]


@dataclass(frozen=True)
class AppSMSProviderView:
    """SMS provider configuration for an app; callbackToken is redacted in repr()."""

    id: str
    appSlug: str
    projectId: str
    environmentId: str
    providerSlug: str
    secretId: str
    apiBaseUrl: str
    rateLimitPerMinute: int
    dailyCap: int
    enabled: bool
    createdAt: str
    updatedAt: str
    senderId: str | None = None
    callbackToken: str | None = field(default=None, repr=False)

    def __repr__(self) -> str:
        token_repr = repr(REDACTED_VALUE) if self.callbackToken else "None"
        return (
            "AppSMSProviderView("
            f"id={self.id!r}, "
            f"appSlug={self.appSlug!r}, "
            f"projectId={self.projectId!r}, "
            f"environmentId={self.environmentId!r}, "
            f"providerSlug={self.providerSlug!r}, "
            f"secretId={self.secretId!r}, "
            f"apiBaseUrl={self.apiBaseUrl!r}, "
            f"senderId={self.senderId!r}, "
            f"callbackToken={token_repr}, "
            f"rateLimitPerMinute={self.rateLimitPerMinute!r}, "
            f"dailyCap={self.dailyCap!r}, "
            f"enabled={self.enabled!r}, "
            f"createdAt={self.createdAt!r}, "
            f"updatedAt={self.updatedAt!r})"
        )

    @classmethod
    def from_payload(cls, payload: dict[str, Any]) -> AppSMSProviderView:
        return cls(
            id=str(payload["id"]),
            appSlug=str(payload["appSlug"]),
            projectId=str(payload["projectId"]),
            environmentId=str(payload["environmentId"]),
            providerSlug=str(payload["providerSlug"]),
            secretId=str(payload["secretId"]),
            apiBaseUrl=str(payload["apiBaseUrl"]),
            senderId=str(payload["senderId"]) if payload.get("senderId") is not None else None,
            callbackToken=str(payload["callbackToken"]) if payload.get("callbackToken") is not None else None,
            rateLimitPerMinute=int(payload["rateLimitPerMinute"]),
            dailyCap=int(payload["dailyCap"]),
            enabled=bool(payload["enabled"]),
            createdAt=str(payload["createdAt"]),
            updatedAt=str(payload["updatedAt"]),
        )


class SendAppNotificationRequest(TypedDict):
    """Send or schedule an idempotent app notification."""

    templateKey: str
    sourceKey: str
    version: NotRequired[int]
    recipientEmail: NotRequired[str]
    recipientPhone: NotRequired[str]
    variables: NotRequired[dict[str, Any]]
    scheduledAt: NotRequired[str]


class AppNotificationSendResult(TypedDict):
    """Acceptance receipt for a sent or scheduled app notification."""

    messageUuid: str
    deliveryUuid: str
    sourceKey: str
    channel: str
    templateKey: str
    templateVersion: int
    state: str
    scheduledAt: NotRequired[str]


class CancelAppNotificationRequest(TypedDict):
    """Cancel a scheduled app notification by its source key."""

    sourceKey: str


class AppNotificationCancelResult(TypedDict):
    """Cancellation receipt for a scheduled app notification."""

    messageUuid: str
    deliveryUuid: str
    sourceKey: str
    state: str
    cancelledAt: str


class AppNotificationStatus(TypedDict):
    """Delivery state for one app notification source key."""

    messageUuid: str
    deliveryUuid: str
    sourceKey: str
    appSlug: str
    channel: str
    state: str
    attemptCount: int
    createdAt: str
    updatedAt: str
    scheduledAt: NotRequired[str]
    sentAt: NotRequired[str]
    cancelledAt: NotRequired[str]
    terminalAt: NotRequired[str]
    providerMessageId: NotRequired[str]
    providerReceiptAt: NotRequired[str]
    failureReason: NotRequired[str]
    lastErrorClass: NotRequired[str]
    lastProviderStatus: NotRequired[int]
    providerDeliveryStatus: NotRequired[str]
    bouncedAt: NotRequired[str]
    nextAction: NotRequired[str]
    attempts: NotRequired[list[NotificationDeliveryAttempt]]


class AppNotificationsClient:
    """Client for ``/v1/app-notifications/{slug}/*`` routes on the server root."""

    def __init__(self, admin: AdminClient) -> None:
        self._admin = admin

    def create_app_notification_template(
        self,
        slug: str,
        request: CreateAppNotificationTemplateRequest,
        options: AdminRequestOptions | None = None,
    ) -> AppNotificationTemplate:
        """Create an immutable version of an app notification template."""
        path = f"{_app_prefix(slug)}/templates"
        return _wire_decode(AppNotificationTemplate, self._request("POST", path, body=dict(request), options=options))

    def list_app_notification_templates(
        self,
        slug: str,
        options: AdminRequestOptions | None = None,
    ) -> AppNotificationTemplateList:
        """List app notification templates for one app."""
        path = f"{_app_prefix(slug)}/templates"
        return _wire_decode(AppNotificationTemplateList, self._request("GET", path, options=options))

    def get_app_notification_template(
        self,
        slug: str,
        template_key: str,
        *,
        version: int | None = None,
        options: AdminRequestOptions | None = None,
    ) -> AppNotificationTemplate:
        """Get the latest (or a specific) version of an app notification template."""
        path = f"{_app_prefix(slug)}/templates/{quote_path(_require_segment(template_key, 'template key'))}"
        return _wire_decode(
            AppNotificationTemplate,
            self._request("GET", path, query={"version": version}, options=options),
        )

    def get_app_notification_template_version(
        self,
        slug: str,
        template_key: str,
        version: int,
        options: AdminRequestOptions | None = None,
    ) -> AppNotificationTemplate:
        """Get one immutable app notification template version by number."""
        path = (
            f"{_app_prefix(slug)}/templates/{quote_path(_require_segment(template_key, 'template key'))}"
            f"/versions/{quote_path(str(version))}"
        )
        return _wire_decode(AppNotificationTemplate, self._request("GET", path, options=options))

    def preview_app_notification_template(
        self,
        slug: str,
        request: PreviewAppNotificationTemplateRequest,
        options: AdminRequestOptions | None = None,
    ) -> RenderedAppNotificationTemplate:
        """Preview rendering an app notification template."""
        path = f"{_app_prefix(slug)}/preview"
        return _wire_decode(
            RenderedAppNotificationTemplate,
            self._request("POST", path, body=dict(request), options=options),
        )

    def preview_app_notification_template_by_key(
        self,
        slug: str,
        template_key: str,
        request: PreviewAppNotificationTemplateRequest,
        options: AdminRequestOptions | None = None,
    ) -> RenderedAppNotificationTemplate:
        """Preview rendering an app notification template identified by its key."""
        path = f"{_app_prefix(slug)}/templates/{quote_path(_require_segment(template_key, 'template key'))}/preview"
        return _wire_decode(
            RenderedAppNotificationTemplate,
            self._request("POST", path, body=dict(request), options=options),
        )

    def get_app_sms_provider(
        self,
        slug: str,
        options: AdminRequestOptions | None = None,
    ) -> AppSMSProviderView:
        """Read SMS provider configuration for an app."""
        path = f"{_app_prefix(slug)}/sms-provider"
        raw = self._request("GET", path, options=options)
        if not isinstance(raw, dict):
            raise ValueError("custd: AppSMSProviderView response must be a JSON object")
        return AppSMSProviderView.from_payload(raw)

    def upsert_app_sms_provider(
        self,
        slug: str,
        request: UpsertAppSMSProviderRequest,
        options: AdminRequestOptions | None = None,
    ) -> AppSMSProviderView:
        """Create or update SMS provider configuration for an app."""
        path = f"{_app_prefix(slug)}/sms-provider"
        raw = self._request("PUT", path, body=dict(request), options=options)
        if not isinstance(raw, dict):
            raise ValueError("custd: AppSMSProviderView response must be a JSON object")
        return AppSMSProviderView.from_payload(raw)

    def send_app_notification(
        self,
        slug: str,
        request: SendAppNotificationRequest,
        options: AdminRequestOptions | None = None,
    ) -> AppNotificationSendResult:
        """Send or schedule an idempotent app notification."""
        path = f"{_app_prefix(slug)}/send"
        return _wire_decode(AppNotificationSendResult, self._request("POST", path, body=dict(request), options=options))

    def cancel_app_notification(
        self,
        slug: str,
        request: CancelAppNotificationRequest,
        options: AdminRequestOptions | None = None,
    ) -> AppNotificationCancelResult:
        """Cancel a scheduled app notification by its source key."""
        path = f"{_app_prefix(slug)}/cancel"
        return _wire_decode(
            AppNotificationCancelResult,
            self._request("POST", path, body=dict(request), options=options),
        )

    def get_app_notification_status(
        self,
        slug: str,
        source_key: str,
        options: AdminRequestOptions | None = None,
    ) -> AppNotificationStatus:
        """Read delivery status for one app notification source key."""
        path = f"{_app_prefix(slug)}/deliveries/{quote_path(_require_segment(source_key, 'source key'))}"
        return _wire_decode(AppNotificationStatus, self._request("GET", path, options=options))

    def _request(
        self,
        method: str,
        path: str,
        *,
        query: dict[str, str | int | bool | None] | None = None,
        body: dict[str, Any] | None = None,
        options: AdminRequestOptions | None = None,
    ) -> object:
        # Notifications live at /v1/app-notifications/* on the server root, never /api/v1/v1/*.
        root = self._admin._client.base_url.rstrip("/").removesuffix("/api/v1")
        url = root + path + _wire_query_string(query)
        headers = self._admin._option_headers(options)
        result = self._admin._transport(method, url, body, headers, self._admin._client.timeout)
        return _wire_answer(int(result["status"]), result.get("body"), path)


def _require_segment(value: str, label: str) -> str:
    trimmed = value.strip()
    if not trimmed:
        raise ValueError(f"custd: app notifications {label} is required")
    return trimmed


def _app_prefix(slug: str) -> str:
    return f"/v1/app-notifications/{quote_path(_require_segment(slug, 'app slug'))}"

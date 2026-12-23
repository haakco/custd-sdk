"""Notification destinations and the email relay.

``client.admin.notification_destinations`` routes one event to
the tenant's chosen destination; ``client.admin.email_relay`` configures and tests the SMTP relay
a tenant's email goes out through.
"""

from __future__ import annotations

from typing import Literal, NotRequired, TypedDict

from ._wire import decode, request
from .client import AdminClient, quote_path

NotificationChannel = Literal["webhook", "slack", "email"]
NotificationDestinationEventSlug = Literal[
    "error_issue_alert",
    "site_finding_opened",
    "site_incident",
    "site_ai_allowance",
    "storage_alert_triggered",
]
NotificationEventSlug = Literal[
    "email_relay_test_send",
    "identity_verify_email",
    "identity_reset_password",
    "user_welcome",
    "application_invitation",
    "error_issue_alert",
    "site_finding_opened",
    "site_incident",
    "site_ai_allowance",
    "storage_alert_triggered",
    "site_status_page_confirm",
    "site_status_page_update",
]


class EmailRelayEffectiveSender(TypedDict):
    fromAddress: str
    fromDisplayName: str
    hasCredential: bool
    relay: str


class EmailRelay(TypedDict):
    createdAt: str
    enabled: bool
    fromAddress: str
    fromDisplayName: str
    hasCredential: bool
    host: str
    port: int
    tlsMode: str
    updatedAt: str
    username: str


class EmailRelayView(TypedDict):
    """A tenant's own relay, None while the tenant sends through Custd's relay, and the sender in effect."""

    effective: EmailRelayEffectiveSender
    relay: EmailRelay | None


class AlertMember(TypedDict):
    """A company member an email alert can be sent to."""

    userUuid: str
    name: str
    email: str


class AlertMemberList(TypedDict):
    """Every current company member an email alert can be sent to."""

    members: list[AlertMember]


class NotificationDestination(TypedDict):
    """On the email channel ``recipients`` are the chosen members still in the company."""

    channel: NotificationChannel
    configured: bool
    recipients: list[AlertMember] | None
    enabled: bool
    eventSlug: NotificationEventSlug


class CampaignTestSelection(TypedDict):
    revision: str
    values: dict[str, str]


class EmailRelayTestSendRequest(TypedDict):
    campaign: NotRequired[CampaignTestSelection]
    receiptRevision: NotRequired[str]
    recipient: str


class EmailRelayTestSendResult(TypedDict):
    accepted: bool
    deliveryUuids: list[str]
    messageUuid: str
    sender: EmailRelayEffectiveSender


class EmailRelayWriteRequest(TypedDict):
    enabled: bool
    fromAddress: str
    fromDisplayName: str
    host: str
    password: str
    port: int
    tlsMode: str
    username: str


class NotificationDestinationRequest(TypedDict):
    """The email channel sends to the members named by user UUID; a non-member answers alert_member_unknown."""

    channel: NotificationChannel
    memberUuids: NotRequired[list[str]]
    enabled: bool


class EmailRelayAdminClient:
    """Configures, tests and clears a tenant's email relay."""

    def __init__(self, admin: AdminClient) -> None:
        self._admin = admin

    def delete(self, tenant_slug: str) -> None:
        """Clear a tenant's email relay."""
        request(self._admin, "DELETE", f"/api/v1/admin/email-relay/{quote_path(tenant_slug)}")

    def get(self, tenant_slug: str) -> EmailRelayView:
        """Get a tenant's email relay and effective sender."""
        return decode(
            EmailRelayView, request(self._admin, "GET", f"/api/v1/admin/email-relay/{quote_path(tenant_slug)}")
        )

    def test_send(self, tenant_slug: str, body: EmailRelayTestSendRequest) -> EmailRelayTestSendResult:
        """Send a test email on a tenant's effective relay."""
        return decode(
            EmailRelayTestSendResult,
            request(
                self._admin, "POST", f"/api/v1/admin/email-relay/{quote_path(tenant_slug)}/test-send", body=dict(body)
            ),
        )

    def put(self, tenant_slug: str, body: EmailRelayWriteRequest) -> EmailRelay:
        """Create or replace a tenant's email relay."""
        return decode(
            EmailRelay,
            request(self._admin, "PUT", f"/api/v1/admin/email-relay/{quote_path(tenant_slug)}", body=dict(body)),
        )


class NotificationDestinationAdminClient:
    """Reads and sets where one notification event is delivered."""

    def __init__(self, admin: AdminClient) -> None:
        self._admin = admin

    def members(self, *, company_slug: str | None = None) -> AlertMemberList:
        """List the company members an email alert can be sent to, for tenant and Site destinations."""
        return decode(
            AlertMemberList,
            request(
                self._admin,
                "GET",
                "/api/v1/notification-destinations/members",
                query={"companySlug": company_slug},
            ),
        )

    def get(
        self, event_slug: NotificationDestinationEventSlug, *, company_slug: str | None = None
    ) -> NotificationDestination:
        """Get where one event is sent for the tenant."""
        return decode(
            NotificationDestination,
            request(
                self._admin,
                "GET",
                f"/api/v1/notification-destinations/{quote_path(event_slug)}",
                query={"companySlug": company_slug},
            ),
        )

    def put(
        self,
        event_slug: NotificationDestinationEventSlug,
        body: NotificationDestinationRequest,
        *,
        company_slug: str | None = None,
    ) -> NotificationDestination:
        """Set where one event is sent for the tenant."""
        return decode(
            NotificationDestination,
            request(
                self._admin,
                "PUT",
                f"/api/v1/notification-destinations/{quote_path(event_slug)}",
                query={"companySlug": company_slug},
                body=dict(body),
            ),
        )

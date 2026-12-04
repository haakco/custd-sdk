"""Campaign email: recipient permission, published revisions, scheduled runs and the welcome series.

``client.admin.campaign_email`` checks, confirms and withdraws a recipient's permission, publishes
and renders immutable email revisions, schedules and cancels campaign runs, and configures the
welcome series and the activation and confirmed-signup facts that drive it.
"""

from __future__ import annotations

from collections.abc import Mapping
from dataclasses import dataclass
from typing import Literal, NotRequired, TypedDict

from ._wire import answer, decode, exchange, request
from .admin_notifications import CampaignTestSelection
from .campaign_email_types import CampaignEmailRevision, CampaignRenderResult
from .client import AdminClient, RequestError, quote_path


class CampaignRunRecipientStatus(TypedDict):
    deliveryUuid: NotRequired[str]
    position: int
    reason: NotRequired[str]
    state: str


class CampaignRunStatus(TypedDict):
    cancelled: int
    cancelledAt: NotRequired[str]
    deliveries: list[CampaignRunRecipientStatus]
    excluded: int
    failed: int
    id: str
    pending: int
    processing: int
    recipients: int
    revision: str
    scheduledAt: str
    sent: int


class CampaignWelcomeEnrollment(TypedDict):
    activatedAt: NotRequired[str]
    contactId: str
    earliestReminderAt: NotRequired[str]
    reminderRunId: NotRequired[str]
    version: NotRequired[str]
    welcomeRunId: NotRequired[str]


class CampaignEmailRecipient(TypedDict):
    email: str


class CampaignEmailPermission(TypedDict):
    confirmedAt: NotRequired[str]
    eligible: bool
    withdrawnAt: NotRequired[str]


class CampaignEmailConfirmation(TypedDict):
    confirmedAt: str
    email: str
    evidenceRef: str
    source: str


class CampaignSignupForm(TypedDict):
    enabled: bool
    url: NotRequired[str]


class CampaignSignupFormRequest(TypedDict):
    enabled: bool


class CampaignAudienceList(TypedDict):
    createdAt: str
    name: str
    signupUrl: NotRequired[str]
    uuid: str


class CampaignAudienceListResponse(TypedDict):
    lists: list[CampaignAudienceList]


class CampaignAudienceListCreateRequest(TypedDict):
    name: str


class CampaignContactField(TypedDict):
    key: str
    label: str
    type: Literal["text", "integer", "boolean", "date"]


class CampaignContactFieldList(TypedDict):
    fields: list[CampaignContactField]


class CampaignContactValue(TypedDict):
    key: str
    text: NotRequired[str]
    integer: NotRequired[int]
    boolean: NotRequired[bool]
    date: NotRequired[str]


class CampaignAudienceSegmentDraft(TypedDict):
    name: str
    audienceListId: str
    predicates: list[CampaignContactValue]


class CampaignAudienceSegment(CampaignAudienceSegmentDraft):
    uuid: str


class CampaignAudienceSegmentList(TypedDict):
    segments: list[CampaignAudienceSegment]


class CampaignContactCSVRefusal(TypedDict):
    row: int
    field: NotRequired[str]
    reason: str


class CampaignContactCSVImport(TypedDict):
    imported: int
    refusals: list[CampaignContactCSVRefusal]


class CampaignContactCSVImportError(RequestError):
    def __init__(self, result: CampaignContactCSVImport, request_id: str | None) -> None:
        super().__init__("custd: campaign contact CSV import refused", status=422, request_id=request_id)
        self.result = result


@dataclass(frozen=True)
class CampaignContactCSVExport:
    content: bytes
    next_after: str = ""


def _response_header(headers: object, name: str) -> str:
    if not isinstance(headers, Mapping):
        return ""
    return next((value for key, value in headers.items() if str(key).lower() == name and isinstance(value, str)), "")


class CampaignContactProfileUpdate(TypedDict):
    email: str
    values: list[CampaignContactValue]


class CampaignContactProfile(TypedDict):
    uuid: str
    email: str


class CampaignContactProfileDetail(CampaignContactProfile):
    values: list[CampaignContactValue]


class PublishCampaignEmailRevisionRequest(TypedDict):
    artifactJson: str
    revision: str


class CampaignRenderRequest(TypedDict):
    slots: dict[str, str]


class CampaignRunScheduleRequest(TypedDict):
    audienceDigest: NotRequired[str]
    audienceListId: NotRequired[str]
    campaign: CampaignTestSelection
    id: str
    recipients: list[str]
    scheduledAt: str


class CampaignWelcomeActivation(TypedDict):
    activatedAt: str
    contactId: str


class CampaignWelcomeSignup(TypedDict):
    confirmedAt: str
    contactId: str
    email: str
    evidenceRef: str
    evidenceSource: str


class CampaignWelcomeDefinition(TypedDict):
    reminder: CampaignTestSelection
    version: str
    welcome: CampaignTestSelection


class CampaignWelcomeState(TypedDict):
    paused: bool
    version: str


class CampaignWelcomePause(TypedDict):
    paused: bool | None


class CampaignEmailAdminClient:
    """Runs the tenant's campaign email: permissions, revisions, runs and the welcome series."""

    def __init__(self, admin: AdminClient) -> None:
        self._admin = admin

    def get_signup_form(self, company_slug: str) -> CampaignSignupForm:
        """Read a tenant's campaign signup form using its administrator credential."""
        return decode(
            CampaignSignupForm,
            request(
                self._admin,
                "GET",
                f"/api/v1/campaign-email/signup-forms/{quote_path(company_slug)}",
            ),
        )

    def set_signup_form(
        self, company_slug: str, body: CampaignSignupFormRequest
    ) -> CampaignSignupForm:
        """Enable or disable a tenant's campaign signup form."""
        return decode(
            CampaignSignupForm,
            request(
                self._admin,
                "PUT",
                f"/api/v1/campaign-email/signup-forms/{quote_path(company_slug)}",
                body=dict(body),
            ),
        )

    def list_audience_lists(self, company_slug: str) -> CampaignAudienceListResponse:
        """List the named campaign audience lists for a tenant."""
        return decode(
            CampaignAudienceListResponse,
            request(
                self._admin,
                "GET",
                f"/api/v1/campaign-email/audience-lists/{quote_path(company_slug)}",
            ),
        )

    def create_audience_list(
        self, company_slug: str, body: CampaignAudienceListCreateRequest
    ) -> CampaignAudienceList:
        """Create a named campaign audience list for a tenant."""
        return decode(
            CampaignAudienceList,
            request(
                self._admin,
                "POST",
                f"/api/v1/campaign-email/audience-lists/{quote_path(company_slug)}",
                body=dict(body),
            ),
        )

    def import_contacts_csv(self, company_slug: str, content: bytes) -> CampaignContactCSVImport:
        """Import one atomic CSV batch without updating consent."""
        path = f"/api/v1/campaign-email/contacts/{quote_path(company_slug)}/import"
        raw = exchange(self._admin, "POST", path, body=content, headers={"Content-Type": "text/csv"})
        status = int(raw["status"])
        body = raw.get("body")
        if status == 422:
            try:
                payload = answer(200, body, path)
            except ValueError:
                payload = None
            if isinstance(payload, dict) and "refusals" in payload:
                raise CampaignContactCSVImportError(
                    decode(CampaignContactCSVImport, payload),
                    _response_header(raw.get("headers"), "x-request-id") or None,
                )
        return decode(CampaignContactCSVImport, answer(status, body, path))

    def export_contacts_csv(self, company_slug: str, after: str = "") -> CampaignContactCSVExport:
        """Read the unmodified CSV bytes and the opaque cursor for the next page."""
        path = f"/api/v1/campaign-email/contacts/{quote_path(company_slug)}/export"
        raw = exchange(self._admin, "GET", path, query={"after": after}, headers={"Accept": "text/csv"})
        status = int(raw["status"])
        body = raw.get("body")
        if status >= 400:
            answer(status, body, path)
        if not isinstance(body, bytes):
            raise ValueError("custd: campaign contact CSV export response must contain bytes")
        return CampaignContactCSVExport(body, _response_header(raw.get("headers"), "x-custd-next-cursor"))

    def list_audience_segments(self, company_slug: str) -> CampaignAudienceSegmentList:
        """List saved contact segments for the named company."""
        path = f"/api/v1/campaign-email/contacts/{quote_path(company_slug)}/segments"
        return decode(CampaignAudienceSegmentList, request(self._admin, "GET", path))

    def create_audience_segment(self, company_slug: str, body: CampaignAudienceSegmentDraft) -> CampaignAudienceSegment:
        """Create a company-owned audience segment using typed predicates."""
        path = f"/api/v1/campaign-email/contacts/{quote_path(company_slug)}/segments"
        return decode(CampaignAudienceSegment, request(self._admin, "POST", path, body=dict(body)))

    def list_contact_fields(self, company_slug: str) -> CampaignContactFieldList:
        """List the named company's campaign contact field definitions."""
        return decode(
            CampaignContactFieldList,
            request(self._admin, "GET", f"/api/v1/campaign-email/contacts/{quote_path(company_slug)}/fields"),
        )

    def create_contact_field(self, company_slug: str, body: CampaignContactField) -> CampaignContactField:
        """Create a typed field for the named company's campaign contacts."""
        return decode(
            CampaignContactField,
            request(
                self._admin,
                "POST",
                f"/api/v1/campaign-email/contacts/{quote_path(company_slug)}/fields",
                body=dict(body),
            ),
        )

    def upsert_contact_profile(
        self, company_slug: str, body: CampaignContactProfileUpdate
    ) -> CampaignContactProfile:
        """Update supplied profile fields without changing campaign email consent."""
        return decode(
            CampaignContactProfile,
            request(
                self._admin, "PUT", f"/api/v1/campaign-email/contacts/{quote_path(company_slug)}", body=dict(body)
            ),
        )

    def get_contact_profile(self, company_slug: str, profile_id: str) -> CampaignContactProfileDetail:
        """Read a company-owned contact profile and its typed values."""
        return decode(
            CampaignContactProfileDetail,
            request(
                self._admin,
                "GET",
                f"/api/v1/campaign-email/contacts/{quote_path(company_slug)}/profiles/{quote_path(profile_id)}",
            ),
        )

    def get_revision(self, revision: str, *, company_slug: str | None = None) -> CampaignEmailRevision:
        """Read an exact email campaign artifact revision."""
        return decode(
            CampaignEmailRevision,
            request(
                self._admin,
                "GET",
                f"/api/v1/admin/campaign-email-revisions/{quote_path(revision)}",
                query={"companySlug": company_slug},
            ),
        )

    def get_run(self, run_id: str, *, company_slug: str | None = None) -> CampaignRunStatus:
        """Inspect campaign run progress."""
        return decode(
            CampaignRunStatus,
            request(
                self._admin,
                "GET",
                f"/api/v1/admin/campaign-email-runs/{quote_path(run_id)}",
                query={"companySlug": company_slug},
            ),
        )

    def get_welcome_contact(self, contact_id: str, *, company_slug: str | None = None) -> CampaignWelcomeEnrollment:
        """Inspect a contact's welcome enrollment and delivery runs."""
        return decode(
            CampaignWelcomeEnrollment,
            request(
                self._admin,
                "GET",
                f"/api/v1/admin/campaign-email-welcome/contacts/{quote_path(contact_id)}",
                query={"companySlug": company_slug},
            ),
        )

    def check_permission(
        self, body: CampaignEmailRecipient, *, company_slug: str | None = None
    ) -> CampaignEmailPermission:
        """Check current campaign email permission."""
        return decode(
            CampaignEmailPermission,
            request(
                self._admin,
                "POST",
                "/api/v1/admin/campaign-email-permissions/check",
                query={"companySlug": company_slug},
                body=dict(body),
            ),
        )

    def confirm_permission(
        self, body: CampaignEmailConfirmation, *, company_slug: str | None = None
    ) -> CampaignEmailPermission:
        """Record an existing verified campaign opt-in."""
        return decode(
            CampaignEmailPermission,
            request(
                self._admin,
                "POST",
                "/api/v1/admin/campaign-email-permissions/confirm",
                query={"companySlug": company_slug},
                body=dict(body),
            ),
        )

    def withdraw_permission(
        self, body: CampaignEmailRecipient, *, company_slug: str | None = None
    ) -> CampaignEmailPermission:
        """Withdraw permission to send campaign email."""
        return decode(
            CampaignEmailPermission,
            request(
                self._admin,
                "POST",
                "/api/v1/admin/campaign-email-permissions/withdraw",
                query={"companySlug": company_slug},
                body=dict(body),
            ),
        )

    def create_revision(
        self, body: PublishCampaignEmailRevisionRequest, *, company_slug: str | None = None
    ) -> CampaignEmailRevision:
        """Publish a trusted-build email campaign artifact."""
        return decode(
            CampaignEmailRevision,
            request(
                self._admin,
                "POST",
                "/api/v1/admin/campaign-email-revisions",
                query={"companySlug": company_slug},
                body=dict(body),
            ),
        )

    def render_revision(self, revision: str, body: CampaignRenderRequest) -> CampaignRenderResult:
        """Render a published email campaign revision."""
        return decode(
            CampaignRenderResult,
            request(
                self._admin,
                "POST",
                f"/api/v1/admin/campaign-email-revisions/{quote_path(revision)}/render",
                body=dict(body),
            ),
        )

    def preview_revision(
        self, revision: str, body: CampaignRenderRequest, *, company_slug: str | None = None
    ) -> CampaignRenderResult:
        """Preview a published email campaign revision without sending."""
        return decode(
            CampaignRenderResult,
            request(
                self._admin,
                "POST",
                f"/api/v1/admin/campaign-email-revisions/{quote_path(revision)}/preview",
                query={"companySlug": company_slug},
                body=dict(body),
            ),
        )

    def start_run(self, body: CampaignRunScheduleRequest, *, company_slug: str | None = None) -> CampaignRunStatus:
        """Schedule a pinned campaign run."""
        return decode(
            CampaignRunStatus,
            request(
                self._admin,
                "POST",
                "/api/v1/admin/campaign-email-runs",
                query={"companySlug": company_slug},
                body=dict(body),
            ),
        )

    def cancel_run(self, run_id: str, *, company_slug: str | None = None) -> CampaignRunStatus:
        """Cancel pending campaign delivery."""
        return decode(
            CampaignRunStatus,
            request(
                self._admin,
                "POST",
                f"/api/v1/admin/campaign-email-runs/{quote_path(run_id)}/cancel",
                query={"companySlug": company_slug},
            ),
        )

    def record_welcome_activation(
        self, body: CampaignWelcomeActivation, *, company_slug: str | None = None
    ) -> CampaignWelcomeEnrollment:
        """Record first-party contact activation and exit the reminder."""
        return decode(
            CampaignWelcomeEnrollment,
            request(
                self._admin,
                "POST",
                "/api/v1/admin/campaign-email-welcome/activation",
                query={"companySlug": company_slug},
                body=dict(body),
            ),
        )

    def record_welcome_confirmed_signup(
        self, body: CampaignWelcomeSignup, *, company_slug: str | None = None
    ) -> CampaignWelcomeEnrollment:
        """Enter a contact with recorded opt-in evidence."""
        return decode(
            CampaignWelcomeEnrollment,
            request(
                self._admin,
                "POST",
                "/api/v1/admin/campaign-email-welcome/confirmed-signup",
                query={"companySlug": company_slug},
                body=dict(body),
            ),
        )

    def put_welcome_definition(
        self, body: CampaignWelcomeDefinition, *, company_slug: str | None = None
    ) -> CampaignWelcomeState:
        """Configure a pinned welcome funnel."""
        return decode(
            CampaignWelcomeState,
            request(
                self._admin,
                "PUT",
                "/api/v1/admin/campaign-email-welcome/definition",
                query={"companySlug": company_slug},
                body=dict(body),
            ),
        )

    def set_welcome_paused(
        self, body: CampaignWelcomePause, *, company_slug: str | None = None
    ) -> CampaignWelcomeState:
        """Pause or resume welcome funnel submissions."""
        return decode(
            CampaignWelcomeState,
            request(
                self._admin,
                "PUT",
                "/api/v1/admin/campaign-email-welcome/pause",
                query={"companySlug": company_slug},
                body=dict(body),
            ),
        )

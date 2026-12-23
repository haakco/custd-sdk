"""Campaign email: recipient permission, published revisions, scheduled runs and journeys.

``client.admin.campaign_email`` checks, confirms and withdraws a recipient's permission, publishes
and renders immutable email revisions, schedules and cancels campaign runs, and builds the email
journeys that contacts follow.
"""

from __future__ import annotations

from collections.abc import Mapping
from dataclasses import dataclass
from typing import Literal, NotRequired, TypedDict

from ._wire import answer, decode, exchange, request
from .admin_company_domains import CompanyDomainRecord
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
    """Set ``audienceSegmentId`` alone, or 1 to 25 ``recipients`` with their ``audienceDigest``."""

    audienceDigest: NotRequired[str]
    audienceListId: NotRequired[str]
    audienceSegmentId: NotRequired[str]
    campaign: CampaignTestSelection
    id: str
    recipients: NotRequired[list[str]]
    scheduledAt: str


class CampaignNewsletterRequest(TypedDict):
    """One published email for a list or a saved segment. Set one of the two audience IDs.

    ``id`` is your UUID for it, and sending the same request again does nothing. ``scheduledAt`` is
    up to seven days ahead; a past time sends now.
    """

    id: str
    scheduledAt: str
    campaign: CampaignTestSelection
    audienceListId: NotRequired[str]
    audienceSegmentId: NotRequired[str]


class CampaignNewsletter(TypedDict):
    """One newsletter and how its emails are doing. ``excluded`` contacts may not be emailed."""

    id: str
    scheduledAt: str
    revision: str
    recipients: int
    excluded: int
    cancelledAt: NotRequired[str]
    pending: int
    processing: int
    sent: int
    failed: int
    cancelled: int


class CampaignNewsletterList(TypedDict):
    newsletters: list[CampaignNewsletter]


CampaignJourneyEntryKind = Literal["signup", "event", "segment", "score"]
CampaignJourneyStepKind = Literal[
    "send", "wait", "condition", "exit", "notify_slack", "notify_webhook", "sync_crm"
]


class CampaignJourneyEntry(TypedDict):
    """Which contacts start a journey. Omit ``audienceListId`` for the default subscription or a segment."""

    kind: CampaignJourneyEntryKind
    audienceListId: NotRequired[str]
    event: NotRequired[str]
    segmentId: NotRequired[str]
    minScore: NotRequired[int]


class CampaignJourneyStep(TypedDict):
    """One step of a journey. Steps run in order.

    Half the contacts get ``emailB`` when it is set. ``waitHours`` counts from when the email before it
    was sent. ``otherwise`` is the later step for an unmet condition; omit it to end the journey.
    """

    id: str
    kind: CampaignJourneyStepKind
    email: NotRequired[CampaignTestSelection]
    emailB: NotRequired[CampaignTestSelection]
    waitHours: NotRequired[int]
    event: NotRequired[str]
    segmentId: NotRequired[str]
    minScore: NotRequired[int]
    otherwise: NotRequired[str]
    messageTitle: NotRequired[str]
    messageBody: NotRequired[str]
    webhookEvent: NotRequired[str]
    connectorId: NotRequired[str]


class CampaignJourneyDefinition(TypedDict):
    """A journey's contacts and steps. ``goal`` is the event that ends it as a success."""

    entry: CampaignJourneyEntry
    goal: NotRequired[str]
    steps: list[CampaignJourneyStep]


class CampaignJourneyDraft(TypedDict):
    name: str
    definition: CampaignJourneyDefinition


class CampaignJourneyContacts(TypedDict):
    """A journey's contact counts. ``completed`` excludes those who reached the goal."""

    active: int
    completed: int
    goal: int
    withdrawn: int
    failed: int


class CampaignJourneyEmail(TypedDict):
    """One email version's results. Add ``linkQuery`` to its links so Site Insights counts the visits."""

    stepId: str
    version: Literal["a", "b"]
    sent: int
    goals: int
    linkQuery: str


class CampaignJourney(TypedDict):
    """A journey and its results. ``running`` is false before the first start and while paused."""

    uuid: str
    name: str
    version: int
    running: bool
    startedAt: NotRequired[str]
    definition: CampaignJourneyDefinition
    contacts: CampaignJourneyContacts
    emails: list[CampaignJourneyEmail]


class CampaignJourneyList(TypedDict):
    journeys: list[CampaignJourney]


class CampaignJourneyRunRequest(TypedDict):
    """Starts or resumes a journey when ``running`` is true and pauses it when false."""

    running: bool


class CampaignContactEvent(TypedDict):
    """Something a contact did in your application. ``id`` is your UUID for it."""

    id: str
    email: str
    name: str
    occurredAt: str


class CampaignContactEventReceipt(TypedDict):
    """``recorded`` is false when the event ID was already reported."""

    recorded: bool


CampaignEmailAddressCheckStatus = Literal["valid", "invalid", "unknown"]
CampaignEmailAddressCheckReason = Literal[
    "mx_found",
    "a_record_fallback",
    "syntax",
    "reserved_domain",
    "null_mx",
    "domain_not_found",
    "no_mail_route",
    "unroutable_mx",
    "dns_lookup_unavailable",
]


class CampaignEmailAddressCheckRequest(TypedDict):
    addresses: list[str]


class CampaignEmailAddressCheckResult(TypedDict):
    input: str
    normalizedEmail: NotRequired[str]
    status: CampaignEmailAddressCheckStatus
    reason: CampaignEmailAddressCheckReason
    isRole: bool
    checkedAt: str


class CampaignEmailAddressCheckResponse(TypedDict):
    results: list[CampaignEmailAddressCheckResult]


class CampaignInboundEmailDomain(TypedDict):
    """A registered inbound reply domain.

    A proven company domain verifies it: ``companyDomain`` names the one that covers it, or the one to
    prove, and while it is unverified ``proofRecord`` is that company domain's one TXT record, which
    proves it and every name under it.
    """

    uuid: str
    domain: str
    companyDomain: NotRequired[str]
    proofRecord: NotRequired[CompanyDomainRecord]
    verifiedAt: NotRequired[str]
    emitContactEvent: bool
    deliverWebhook: bool
    retentionDays: int
    revokedAt: NotRequired[str]
    createdAt: str
    updatedAt: str


class CampaignInboundEmailDomainCreateRequest(TypedDict):
    domain: str
    emitContactEvent: NotRequired[bool]
    deliverWebhook: NotRequired[bool]
    retentionDays: NotRequired[int]


class CampaignInboundEmailDomainList(TypedDict):
    domains: list[CampaignInboundEmailDomain]


class CampaignInboundEmailEraseRequest(TypedDict):
    messageUuid: NotRequired[str]
    email: NotRequired[str]


class CampaignInboundEmailEraseResponse(TypedDict):
    deleted: int


class CampaignTrackingSettings(TypedDict):
    trackingEnabled: bool
    openTrackingEnabled: bool
    clickTrackingEnabled: bool
    brandedBaseUrl: str
    archiveEnabled: bool
    archiveRetentionDays: int
    operatorArchiveAllowed: bool
    updatedAt: NotRequired[str]


class CampaignTrackingSettingsRequest(TypedDict):
    trackingEnabled: bool
    openTrackingEnabled: bool
    clickTrackingEnabled: bool
    brandedBaseUrl: str
    archiveEnabled: bool
    archiveRetentionDays: int


class CampaignTrackingCounts(TypedDict):
    humanOpens: int
    automatedOpens: int
    humanClicks: int
    automatedClicks: int


class CampaignTrackingStepSummary(TypedDict):
    stepId: str
    emailVersion: NotRequired[str]
    counts: CampaignTrackingCounts


class CampaignTrackingSummary(TypedDict):
    deliveryUuid: NotRequired[str]
    runId: NotRequired[str]
    journeyId: NotRequired[str]
    counts: CampaignTrackingCounts
    byStep: NotRequired[list[CampaignTrackingStepSummary]]


class CampaignMessageArchiveItem(TypedDict):
    deliveryUuid: str
    messageUuid: str
    templateId: str
    recipientEmail: str
    fromAddress: str
    subject: str
    compressedBytes: int
    sentAt: str
    expiresAt: str


class CampaignMessageArchiveDetail(CampaignMessageArchiveItem):
    html: str
    text: str


class CampaignMessageArchiveList(TypedDict):
    items: list[CampaignMessageArchiveItem]


class CampaignMessageArchiveEraseRequest(TypedDict):
    recipientEmail: NotRequired[str]
    deliveryUuid: NotRequired[str]


class CampaignMessageArchiveEraseResponse(TypedDict):
    erasedCount: int


CampaignLeadScoreTriggerKind = Literal["event", "field"]


class CampaignLeadScoreRule(TypedDict):
    uuid: str
    name: str
    enabled: bool
    triggerKind: CampaignLeadScoreTriggerKind
    eventName: NotRequired[str]
    fieldKey: NotRequired[str]
    fieldType: NotRequired[str]
    textValue: NotRequired[str]
    integerValue: NotRequired[int]
    booleanValue: NotRequired[bool]
    dateValue: NotRequired[str]
    points: int
    maxPerContact: NotRequired[int]
    createdAt: str
    updatedAt: str


class CampaignLeadScoreRuleRequest(TypedDict):
    name: str
    enabled: NotRequired[bool]
    triggerKind: CampaignLeadScoreTriggerKind
    eventName: NotRequired[str]
    fieldKey: NotRequired[str]
    fieldType: NotRequired[Literal["text", "integer", "boolean", "date"]]
    textValue: NotRequired[str]
    integerValue: NotRequired[int]
    booleanValue: NotRequired[bool]
    dateValue: NotRequired[str]
    points: int
    maxPerContact: NotRequired[int]


class CampaignLeadScoreRuleList(TypedDict):
    rules: list[CampaignLeadScoreRule]


class CampaignContactLeadScore(TypedDict):
    email: str
    score: int
    updatedAt: str


class CampaignContactLeadScoreList(TypedDict):
    scores: list[CampaignContactLeadScore]


CampaignCRMSyncDeliveryState = Literal["pending", "sent", "failed", "revoked"]


class CampaignCRMConnector(TypedDict):
    uuid: str
    name: str
    endpointUrl: str
    authHeaderName: str
    hasCredential: bool
    fieldMapping: dict[str, str]
    enabled: bool
    revokedAt: NotRequired[str]
    createdAt: str
    updatedAt: str


class CampaignCRMConnectorRequest(TypedDict):
    name: str
    endpointUrl: str
    authHeaderName: NotRequired[str]
    credential: NotRequired[str]
    clearCredential: NotRequired[bool]
    fieldMapping: NotRequired[dict[str, str]]
    enabled: NotRequired[bool]


class CampaignCRMConnectorList(TypedDict):
    connectors: list[CampaignCRMConnector]


class CampaignCRMSyncRequest(TypedDict):
    email: str
    idempotencyKey: NotRequired[str]


class CampaignCRMSyncDelivery(TypedDict):
    uuid: str
    connectorId: str
    idempotencyKey: str
    email: str
    journeyId: NotRequired[str]
    stepId: NotRequired[str]
    payloadHash: str
    state: CampaignCRMSyncDeliveryState
    attemptCount: int
    lastStatus: NotRequired[int]
    lastErrorClass: NotRequired[str]
    createdAt: str
    updatedAt: str


class CampaignCRMSyncDeliveryList(TypedDict):
    deliveries: list[CampaignCRMSyncDelivery]


class CampaignEmailAdminClient:
    """Runs the tenant's campaign email: permissions, revisions, runs and journeys."""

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

    def list_newsletters(self, company_slug: str) -> CampaignNewsletterList:
        """List the named company's latest newsletters, newest first."""
        return decode(CampaignNewsletterList, request(self._admin, "GET", _newsletters_path(company_slug)))

    def schedule_newsletter(self, company_slug: str, body: CampaignNewsletterRequest) -> CampaignNewsletter:
        """Send a newsletter to the confirmed subscribers of a list or segment."""
        path = _newsletters_path(company_slug)
        return decode(CampaignNewsletter, request(self._admin, "POST", path, body=dict(body)))

    def cancel_newsletter(self, company_slug: str, newsletter_id: str) -> CampaignNewsletter:
        """Stop the emails that have not been handed over yet."""
        path = f"{_newsletters_path(company_slug)}/{quote_path(newsletter_id)}/cancel"
        return decode(CampaignNewsletter, request(self._admin, "POST", path))

    def list_journeys(self, company_slug: str) -> CampaignJourneyList:
        """List the named company's email journeys and their results."""
        return decode(CampaignJourneyList, request(self._admin, "GET", _journeys_path(company_slug)))

    def create_journey(self, company_slug: str, body: CampaignJourneyDraft) -> CampaignJourney:
        """Add an email journey. It stays stopped until ``run_journey`` starts it."""
        return decode(CampaignJourney, request(self._admin, "POST", _journeys_path(company_slug), body=dict(body)))

    def save_journey(self, company_slug: str, journey_id: str, body: CampaignJourneyDraft) -> CampaignJourney:
        """Give an email journey a new version."""
        path = f"{_journeys_path(company_slug)}/{quote_path(journey_id)}"
        return decode(CampaignJourney, request(self._admin, "PUT", path, body=dict(body)))

    def run_journey(self, company_slug: str, journey_id: str, body: CampaignJourneyRunRequest) -> CampaignJourney:
        """Start, resume or pause an email journey."""
        path = f"{_journeys_path(company_slug)}/{quote_path(journey_id)}/running"
        return decode(CampaignJourney, request(self._admin, "PUT", path, body=dict(body)))

    def record_contact_event(self, company_slug: str, body: CampaignContactEvent) -> CampaignContactEventReceipt:
        """Report what a contact did in your application.

        A client using a machine credential with ``events.write`` can call it, and repeating an event
        ID is safe.
        """
        path = f"/api/v1/campaign-email/contacts/{quote_path(company_slug)}/events"
        return decode(CampaignContactEventReceipt, request(self._admin, "POST", path, body=dict(body)))

    def check_email_addresses(
        self, company_slug: str, body: CampaignEmailAddressCheckRequest
    ) -> CampaignEmailAddressCheckResponse:
        """Check a bounded batch of email addresses for syntax and mail-route validity."""
        path = f"/api/v1/campaign-email/address-checks/{quote_path(company_slug)}"
        return decode(CampaignEmailAddressCheckResponse, request(self._admin, "POST", path, body=dict(body)))

    def list_inbound_email_domains(self, company_slug: str) -> CampaignInboundEmailDomainList:
        """List the named company's registered inbound reply domains."""
        return decode(
            CampaignInboundEmailDomainList,
            request(self._admin, "GET", _inbound_domains_path(company_slug)),
        )

    def create_inbound_email_domain(
        self, company_slug: str, body: CampaignInboundEmailDomainCreateRequest
    ) -> CampaignInboundEmailDomain:
        """Register an inbound reply domain for the named company."""
        return decode(
            CampaignInboundEmailDomain,
            request(self._admin, "POST", _inbound_domains_path(company_slug), body=dict(body)),
        )

    def verify_inbound_email_domain(self, company_slug: str, domain_id: str) -> CampaignInboundEmailDomain:
        """Verify the domain once a proven company domain covers it.

        Until then it returns the domain unverified (no ``verifiedAt``) with the company domain's
        ``proofRecord`` to publish; that is not an error. A verified domain is never checked again.
        """
        path = f"{_inbound_domains_path(company_slug)}/{quote_path(domain_id)}/verify"
        return decode(CampaignInboundEmailDomain, request(self._admin, "POST", path))

    def revoke_inbound_email_domain(self, company_slug: str, domain_id: str) -> None:
        """Revoke an inbound reply domain."""
        path = f"{_inbound_domains_path(company_slug)}/{quote_path(domain_id)}"
        request(self._admin, "DELETE", path)

    def erase_inbound_email_messages(
        self, company_slug: str, body: CampaignInboundEmailEraseRequest
    ) -> CampaignInboundEmailEraseResponse:
        """Erase stored inbound messages by message UUID or sender email."""
        path = f"/api/v1/campaign-email/inbound-messages/{quote_path(company_slug)}/erase"
        return decode(CampaignInboundEmailEraseResponse, request(self._admin, "POST", path, body=dict(body)))

    def get_tracking_settings(self, company_slug: str) -> CampaignTrackingSettings:
        """Read the named company's email tracking and archive settings."""
        path = f"/api/v1/campaign-email/tracking-settings/{quote_path(company_slug)}"
        return decode(CampaignTrackingSettings, request(self._admin, "GET", path))

    def update_tracking_settings(
        self, company_slug: str, body: CampaignTrackingSettingsRequest
    ) -> CampaignTrackingSettings:
        """Update the named company's email tracking and archive settings."""
        path = f"/api/v1/campaign-email/tracking-settings/{quote_path(company_slug)}"
        return decode(CampaignTrackingSettings, request(self._admin, "PUT", path, body=dict(body)))

    def get_tracking_metrics(
        self,
        company_slug: str,
        *,
        delivery_uuid: str | None = None,
        run_id: str | None = None,
        journey_id: str | None = None,
    ) -> CampaignTrackingSummary:
        """Read open and click tracking metrics for the named company."""
        path = f"/api/v1/campaign-email/tracking-metrics/{quote_path(company_slug)}"
        return decode(
            CampaignTrackingSummary,
            request(
                self._admin,
                "GET",
                path,
                query={"deliveryUuid": delivery_uuid, "runId": run_id, "journeyId": journey_id},
            ),
        )

    def list_message_archives(
        self,
        company_slug: str,
        *,
        recipient: str | None = None,
        delivery_uuid: str | None = None,
    ) -> CampaignMessageArchiveList:
        """List archived email messages for the named company."""
        return decode(
            CampaignMessageArchiveList,
            request(
                self._admin,
                "GET",
                _archives_path(company_slug),
                query={"recipient": recipient, "deliveryUuid": delivery_uuid},
            ),
        )

    def get_message_archive(self, company_slug: str, delivery_uuid: str) -> CampaignMessageArchiveDetail:
        """Read one archived email message including its HTML and text bodies."""
        path = f"{_archives_path(company_slug)}/{quote_path(delivery_uuid)}"
        return decode(CampaignMessageArchiveDetail, request(self._admin, "GET", path))

    def erase_message_archives(
        self, company_slug: str, body: CampaignMessageArchiveEraseRequest
    ) -> CampaignMessageArchiveEraseResponse:
        """Erase archived messages by recipient email and/or delivery UUID."""
        path = f"{_archives_path(company_slug)}/erase"
        return decode(CampaignMessageArchiveEraseResponse, request(self._admin, "POST", path, body=dict(body)))

    def list_lead_score_rules(self, company_slug: str) -> CampaignLeadScoreRuleList:
        """List lead scoring rules for the named company."""
        return decode(
            CampaignLeadScoreRuleList,
            request(self._admin, "GET", _lead_score_rules_path(company_slug)),
        )

    def create_lead_score_rule(
        self, company_slug: str, body: CampaignLeadScoreRuleRequest
    ) -> CampaignLeadScoreRule:
        """Create a lead scoring rule for the named company."""
        return decode(
            CampaignLeadScoreRule,
            request(self._admin, "POST", _lead_score_rules_path(company_slug), body=dict(body)),
        )

    def update_lead_score_rule(
        self, company_slug: str, rule_id: str, body: CampaignLeadScoreRuleRequest
    ) -> CampaignLeadScoreRule:
        """Update an existing lead scoring rule."""
        path = f"{_lead_score_rules_path(company_slug)}/{quote_path(rule_id)}"
        return decode(CampaignLeadScoreRule, request(self._admin, "PUT", path, body=dict(body)))

    def delete_lead_score_rule(self, company_slug: str, rule_id: str) -> None:
        """Delete a lead scoring rule."""
        path = f"{_lead_score_rules_path(company_slug)}/{quote_path(rule_id)}"
        request(self._admin, "DELETE", path)

    def list_lead_scores(
        self,
        company_slug: str,
        *,
        email: str | None = None,
        limit: int | None = None,
    ) -> CampaignContactLeadScoreList:
        """List materialized contact lead scores for the named company."""
        path = f"/api/v1/campaign-email/lead-scoring/scores/{quote_path(company_slug)}"
        return decode(
            CampaignContactLeadScoreList,
            request(self._admin, "GET", path, query={"email": email, "limit": limit}),
        )

    def list_crm_connectors(self, company_slug: str) -> CampaignCRMConnectorList:
        """List CRM sync connectors configured for the named company."""
        return decode(
            CampaignCRMConnectorList,
            request(self._admin, "GET", _crm_connectors_path(company_slug)),
        )

    def create_crm_connector(
        self, company_slug: str, body: CampaignCRMConnectorRequest
    ) -> CampaignCRMConnector:
        """Create a revocable CRM sync connector for the named company."""
        return decode(
            CampaignCRMConnector,
            request(self._admin, "POST", _crm_connectors_path(company_slug), body=dict(body)),
        )

    def update_crm_connector(
        self, company_slug: str, connector_id: str, body: CampaignCRMConnectorRequest
    ) -> CampaignCRMConnector:
        """Update a CRM sync connector."""
        path = f"{_crm_connectors_path(company_slug)}/{quote_path(connector_id)}"
        return decode(CampaignCRMConnector, request(self._admin, "PUT", path, body=dict(body)))

    def revoke_crm_connector(self, company_slug: str, connector_id: str) -> CampaignCRMConnector:
        """Revoke a CRM sync connector and its stored credential."""
        path = f"{_crm_connectors_path(company_slug)}/{quote_path(connector_id)}/revoke"
        return decode(CampaignCRMConnector, request(self._admin, "POST", path))

    def queue_crm_sync(
        self, company_slug: str, connector_id: str, body: CampaignCRMSyncRequest
    ) -> CampaignCRMSyncDelivery:
        """Queue an idempotent contact sync to a CRM connector."""
        path = f"{_crm_connectors_path(company_slug)}/{quote_path(connector_id)}/sync"
        return decode(CampaignCRMSyncDelivery, request(self._admin, "POST", path, body=dict(body)))

    def list_crm_sync_deliveries(
        self,
        company_slug: str,
        connector_id: str,
        *,
        limit: int | None = None,
    ) -> CampaignCRMSyncDeliveryList:
        """List recent sync deliveries for one CRM connector."""
        path = f"{_crm_connectors_path(company_slug)}/{quote_path(connector_id)}/deliveries"
        return decode(
            CampaignCRMSyncDeliveryList,
            request(self._admin, "GET", path, query={"limit": limit}),
        )


def _newsletters_path(company_slug: str) -> str:
    return f"/api/v1/campaign-email/newsletters/{quote_path(company_slug)}"


def _journeys_path(company_slug: str) -> str:
    return f"/api/v1/campaign-email/journeys/{quote_path(company_slug)}"


def _inbound_domains_path(company_slug: str) -> str:
    return f"/api/v1/campaign-email/inbound-domains/{quote_path(company_slug)}"


def _archives_path(company_slug: str) -> str:
    return f"/api/v1/campaign-email/archives/{quote_path(company_slug)}"


def _lead_score_rules_path(company_slug: str) -> str:
    return f"/api/v1/campaign-email/lead-scoring/rules/{quote_path(company_slug)}"


def _crm_connectors_path(company_slug: str) -> str:
    return f"/api/v1/campaign-email/crm-connectors/{quote_path(company_slug)}"

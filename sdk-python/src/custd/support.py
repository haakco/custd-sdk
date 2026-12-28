"""Custd Support Desk SDK (client-server, staff/desk, and Custd sign-in token helper)."""

from __future__ import annotations

import base64
import io
import json
import uuid
from collections.abc import Mapping
from typing import TYPE_CHECKING, Any, NotRequired, TypedDict, cast

from ._wire import AdminRequestOptions, Caller, QueryValue, query_string, segment
from ._wire import decode as _wire_decode
from .account_help import (
    ListSupportTicketsResponse,
    OpenSupportTicketResponse,
    SupportPublicTicketSummary,
    SupportRequester,
)
from .errors import RequestError
from .transport import (
    REQUEST_ID_HEADER,
    AdminTransport,
    BinaryWriter,
    assert_secure_or_local_http,
    copy_stream,
    default_admin_transport,
    read_refusal,
)
from .version import IDENTITY

if TYPE_CHECKING:
    from .client import AdminClient

__all__ = [
    "AddSupportMailboxSourceRequest",
    "AddSupportMessageRequest",
    "AddSupportStaffNoteRequest",
    "AddSupportTicketLinkRequest",
    "AssignSupportTicketRequest",
    "ConnectSupportDeskEnvironmentRequest",
    "CreateSupportDeskRequest",
    "CreateSupportDeskResponse",
    "CreateSupportDownloadLinkInput",
    "CreateSupportMailboxRequest",
    "LinkSupportTicketAccountRequest",
    "ListSupportDeskEnvironmentsResponse",
    "ListSupportDesksResponse",
    "ListSupportMailboxesResponse",
    "ListSupportMessagesResponse",
    "ListSupportQueueResponse",
    "ListSupportRequestersResponse",
    "MarkSupportTicketReadRequest",
    "MoveSupportTicketMailboxRequest",
    "OpenHeldSupportMailboxMailResponse",
    "OpenSupportStaffTicketRequest",
    "OpenSupportTicketRequest",
    "ReplySupportStaffTicketRequest",
    "ResolveSupportTicketRequest",
    "SUPPORT_CODE_FILE_TOO_LARGE",
    "SUPPORT_CODE_REPLY_ALREADY_SENT",
    "SUPPORT_CODE_FILES_TOO_LARGE",
    "SUPPORT_CODE_TAG_NAME_TAKEN",
    "SUPPORT_CODE_TOO_MANY_TAGS",
    "SUPPORT_CODE_SAVED_REPLY_TITLE_TAKEN",
    "SUPPORT_CODE_TOO_MANY_SAVED_REPLIES",
    "SUPPORT_CODE_TICKET_NOT_WAITING",
    "SUPPORT_CODE_TICKET_MERGED",
    "SUPPORT_CODE_DIFFERENT_CUSTOMER",
    "SUPPORT_CODE_HOLDS_MERGED_TICKETS",
    "SUPPORT_CODE_FILE_TYPE_REFUSED",
    "SUPPORT_CODE_KEY_REUSED",
    "SUPPORT_CODE_NOT_ENABLED",
    "SUPPORT_CODE_NOT_FOUND",
    "SUPPORT_CODE_TICKET_CHANGED",
    "SUPPORT_CODE_TICKET_CLOSED",
    "SUPPORT_CODE_TOO_MANY_MESSAGES",
    "SUPPORT_CODE_TOO_MANY_OPEN_TICKETS",
    "SUPPORT_CODE_UNAVAILABLE",
    "SaveSupportDraftRequest",
    "SupportAccount",
    "SupportActiveWriter",
    "SupportActor",
    "SupportActorUser",
    "SupportAttachment",
    "SupportClient",
    "SupportDelivery",
    "SupportDesk",
    "SupportDeskEnvironment",
    "SupportDeskSettings",
    "SupportDeskStatus",
    "SupportDeskUsage",
    "SupportFairUseCaps",
    "SupportHeldMailFailure",
    "SupportHeldReason",
    "SupportDownloadLink",
    "SupportEnvironmentClient",
    "SupportEnvironmentNoticeStaff",
    "SupportErasureSummary",
    "SupportError",
    "SupportExport",
    "SupportExportDownload",
    "SupportExportCounts",
    "SupportExportManifest",
    "SupportMailbox",
    "SupportMailboxSource",
    "SupportPublicMessage",
    "SupportPublicTicketDetail",
    "SupportRequesterSummary",
    "SupportStaffDraft",
    "SupportStaffMessage",
    "SupportStaffQueueItem",
    "SupportStaffTicket",
    "SupportStaffTicketDetail",
    "SupportStaffTicketEvent",
    "ListSupportStaffResponse",
    "ScheduleSupportStaffReplyRequest",
    "SupportQueueLiveGrant",
    "SupportQueueSummary",
    "SupportReplyRules",
    "ChangeSupportTicketTagsRequest",
    "ListSupportSavedRepliesResponse",
    "ListSupportTagsResponse",
    "MergeSupportTicketRequest",
    "RenameSupportTagRequest",
    "SetSupportTicketPriorityRequest",
    "SnoozeSupportTicketRequest",
    "SupportDeskTag",
    "SupportSavedReply",
    "SupportSavedReplyRequest",
    "SupportTag",
    "SupportTicketRef",
    "SupportTicketTagsResponse",
    "SupportScheduledReply",
    "SupportStaffMember",
    "SupportTicketViewer",
    "SupportTicketEmailStaff",
    "SupportTicketEmailStaffMember",
    "SupportTicketLink",
    "TestSupportMailboxSourceRequest",
    "TestSupportMailboxSourceResponse",
    "UpdateSupportDeskSettingsInput",
    "UpdateSupportMailboxRequest",
    "download_support_attachment_by_token",
    "is_support_unavailable_error",
    "support_actor_from_sign_in_token",
]


SUPPORT_CODE_NOT_ENABLED = "support_not_enabled"
SUPPORT_CODE_NOT_FOUND = "not_found"
SUPPORT_CODE_TICKET_CLOSED = "ticket_closed"
SUPPORT_CODE_TICKET_CHANGED = "ticket_changed"
SUPPORT_CODE_TOO_MANY_OPEN_TICKETS = "too_many_open_tickets"
SUPPORT_CODE_TOO_MANY_MESSAGES = "too_many_messages"
SUPPORT_CODE_KEY_REUSED = "key_reused"
SUPPORT_CODE_FILE_TYPE_REFUSED = "file_type_refused"
SUPPORT_CODE_FILE_TOO_LARGE = "file_too_large"
SUPPORT_CODE_REPLY_ALREADY_SENT = "reply_already_sent"
SUPPORT_CODE_FILES_TOO_LARGE = "files_too_large"
SUPPORT_CODE_TAG_NAME_TAKEN = "tag_name_taken"
SUPPORT_CODE_TOO_MANY_TAGS = "too_many_tags"
SUPPORT_CODE_SAVED_REPLY_TITLE_TAKEN = "saved_reply_title_taken"
SUPPORT_CODE_TOO_MANY_SAVED_REPLIES = "too_many_saved_replies"
SUPPORT_CODE_TICKET_NOT_WAITING = "ticket_not_waiting"
SUPPORT_CODE_TICKET_MERGED = "ticket_merged"
SUPPORT_CODE_DIFFERENT_CUSTOMER = "different_customer"
SUPPORT_CODE_HOLDS_MERGED_TICKETS = "holds_merged_tickets"
SUPPORT_CODE_UNAVAILABLE = "unavailable"


class SupportAccount(TypedDict):
    id: str
    name: NotRequired[str]


class SupportActorUser(TypedDict):
    id: str
    name: NotRequired[str]
    email: NotRequired[str]
    emailVerified: NotRequired[bool]


class SupportActor(TypedDict):
    account: SupportAccount
    user: SupportActorUser


class SupportTicketLink(TypedDict):
    kind: str
    id: str
    url: NotRequired[str]
    appEnvironmentUuid: NotRequired[str]
    consolePath: NotRequired[str]
    linkUuid: NotRequired[str]
    label: NotRequired[str]
    staffOnly: NotRequired[bool]
    createdAt: NotRequired[str]


class OpenSupportTicketRequest(TypedDict):
    account: SupportAccount
    user: SupportActorUser
    subject: str
    text: str
    mailboxUuid: NotRequired[str]
    links: NotRequired[list[SupportTicketLink]]
    attachmentUuids: NotRequired[list[str]]


class SupportPublicTicketDetail(TypedDict):
    ticket: SupportPublicTicketSummary
    participants: list[SupportRequester]
    links: list[SupportTicketLink]


class SupportPublicMessage(TypedDict):
    messageUuid: str
    ticketUuid: str
    sequence: int
    authorKind: str
    authorName: str
    sourceSlug: str
    text: str
    createdAt: str
    authorExternalId: NotRequired[str]
    attachments: NotRequired[list[SupportAttachment]]


class ListSupportMessagesResponse(TypedDict):
    items: list[SupportPublicMessage]


class AddSupportMessageRequest(TypedDict):
    accountId: str
    user: SupportActorUser
    text: str
    attachmentUuids: NotRequired[list[str]]


class ResolveSupportTicketRequest(TypedDict):
    accountId: str
    user: SupportActorUser


class MarkSupportTicketReadRequest(TypedDict):
    accountId: str
    userId: str
    lastReadSequence: int


class SupportAttachment(TypedDict):
    attachmentUuid: str
    filename: str
    contentType: str
    sizeBytes: int
    createdAt: str
    ticketUuid: NotRequired[str]
    messageUuid: NotRequired[str]


class CreateSupportDownloadLinkInput(TypedDict, total=False):
    accountId: str
    disposition: str
    ttlSeconds: int


class SupportDownloadLink(TypedDict):
    url: str
    expiresAt: str
    attachmentUuid: str
    filename: str
    contentType: str
    sizeBytes: int
    disposition: str


class SupportErasureSummary(TypedDict):
    deskUuid: str
    accountUuid: str
    erasedTickets: int
    deletedFiles: int
    deletedInboundMessages: int
    invalidatedExports: int
    environmentUuid: NotRequired[str]


class SupportHeldReason(TypedDict):
    """Held emails that share one reason, such as ``rate_limited`` or ``daily_cap``."""

    reason: str
    count: int


class SupportDesk(TypedDict):
    deskUuid: str
    name: str
    enabled: bool
    retentionDays: int
    autoResolveDays: int
    autoCloseDays: int
    reminderHours: int | None
    createdAt: str
    updatedAt: str
    heldCount: NotRequired[int]
    heldReasons: NotRequired[list[SupportHeldReason] | None]


class ListSupportDesksResponse(TypedDict):
    items: list[SupportDesk]


class CreateSupportDeskRequest(TypedDict):
    name: str
    enabled: NotRequired[bool]
    retentionDays: NotRequired[int]
    autoResolveDays: NotRequired[int]
    autoCloseDays: NotRequired[int]
    reminderHours: NotRequired[int]
    defaultMailboxName: NotRequired[str]
    defaultSenderName: NotRequired[str]


class SupportMailboxSource(TypedDict):
    sourceUuid: str
    mailboxUuid: str
    sourceSlug: str
    state: str
    createdAt: str
    updatedAt: NotRequired[str]
    intakeAddress: NotRequired[str]
    lastItemReceivedAt: NotRequired[str]
    lastError: NotRequired[str]
    testVerified: NotRequired[bool]
    heldCount: NotRequired[int]


class SupportMailbox(TypedDict):
    mailboxUuid: str
    deskUuid: str
    name: str
    senderName: str
    staffNoticeMode: str
    isDefault: bool
    createdAt: str
    updatedAt: str
    replyDomain: NotRequired[str | None]
    sources: NotRequired[list[SupportMailboxSource]]
    heldCount: NotRequired[int]


class CreateSupportDeskResponse(TypedDict):
    desk: SupportDesk
    defaultMailbox: SupportMailbox


class SupportEnvironmentNoticeStaff(TypedDict):
    environmentUuid: str
    staffUserUuids: list[str]


class SupportDeskSettings(TypedDict):
    desk: SupportDesk
    environmentNoticeStaff: list[SupportEnvironmentNoticeStaff]


class UpdateSupportDeskSettingsInput(TypedDict, total=False):
    name: str
    enabled: bool
    retentionDays: int
    autoResolveDays: int
    autoCloseDays: int
    clearReminderHours: bool
    reminderHours: int
    environmentNoticeStaff: list[SupportEnvironmentNoticeStaff]


class SupportDeskUsage(TypedDict):
    """Today's use (UTC day) of the desk's busiest environment for each counter."""

    day: str
    ticketsOpened: int
    messagesCount: int
    emailsSent: int
    attachmentBytes: int


class SupportFairUseCaps(TypedDict):
    """Daily limits of one environment on a desk."""

    maxTicketsPerDay: int
    maxMessagesPerDay: int
    maxEmailsPerDay: int
    maxAttachmentBytesPerDay: int


class SupportDeskStatus(TypedDict):
    failedDeliveryCount: int
    usageToday: SupportDeskUsage
    fairUseCaps: SupportFairUseCaps
    betaFreeTier: bool
    oldestWaitingEmailAt: NotRequired[str]
    lastInboundReplyAt: NotRequired[str]


class SupportTicketEmailStaffMember(TypedDict):
    userUuid: str
    name: str
    email: str
    enabled: bool


class SupportTicketEmailStaff(TypedDict):
    items: list[SupportTicketEmailStaffMember]
    everyoneTurnedOff: bool


class ListSupportMailboxesResponse(TypedDict):
    items: list[SupportMailbox]


class CreateSupportMailboxRequest(TypedDict):
    name: str
    senderName: NotRequired[str]
    replyDomain: NotRequired[str | None]
    staffNoticeMode: NotRequired[str]


class UpdateSupportMailboxRequest(TypedDict, total=False):
    name: str
    senderName: str
    clearReplyDomain: bool
    replyDomain: str | None
    staffNoticeMode: str


class SupportDeskEnvironment(TypedDict):
    appName: str
    createdAt: str
    deskUuid: str
    environmentUuid: str
    updatedAt: str


class ListSupportDeskEnvironmentsResponse(TypedDict):
    items: list[SupportDeskEnvironment]


class ConnectSupportDeskEnvironmentRequest(TypedDict, total=False):
    appName: str


class AddSupportMailboxSourceRequest(TypedDict, total=False):
    sourceSlug: str


class TestSupportMailboxSourceRequest(TypedDict):
    forwardEmail: str


class TestSupportMailboxSourceResponse(TypedDict):
    messageId: str
    sentAt: str
    sentTo: str
    sourceUuid: str


class SupportHeldMailFailure(TypedDict):
    """Why one held email could not be opened; ``code`` is absent when Custd was at fault."""

    inboundUuid: str
    code: NotRequired[str]
    message: str


class OpenHeldSupportMailboxMailResponse(TypedDict):
    openedCount: int
    tickets: list[SupportStaffTicket]
    failedCount: int
    failures: list[SupportHeldMailFailure] | None


class AddSupportTicketLinkRequest(TypedDict):
    kind: str
    targetUuid: str


class MoveSupportTicketMailboxRequest(TypedDict):
    mailboxUuid: str


class LinkSupportTicketAccountRequest(TypedDict):
    accountId: str
    accountName: NotRequired[str]
    environmentUuid: str


class SupportRequesterSummary(TypedDict):
    requester: SupportRequester
    ticketCount: int


class ListSupportRequestersResponse(TypedDict):
    items: list[SupportRequesterSummary]


class SupportTicketRef(TypedDict):
    """Another ticket of the same customer."""

    ticketUuid: str
    number: int
    subject: str


class SupportTag(TypedDict):
    tagUuid: str
    name: str


class SupportDeskTag(SupportTag):
    """One of a desk's tags, with the number of tickets that have it."""

    ticketCount: int


class ListSupportTagsResponse(TypedDict):
    tags: list[SupportDeskTag]


class RenameSupportTagRequest(TypedDict):
    name: str


class ChangeSupportTicketTagsRequest(TypedDict, total=False):
    """Tags to add and remove by name. A new name is created."""

    add: list[str]
    remove: list[str]


class SupportTicketTagsResponse(TypedDict):
    tags: list[SupportTag]


class SupportSavedReply(TypedDict):
    """A text the team sends often."""

    savedReplyUuid: str
    title: str
    text: str
    updatedAt: str


class ListSupportSavedRepliesResponse(TypedDict):
    savedReplies: list[SupportSavedReply]


class SupportSavedReplyRequest(TypedDict):
    """The whole of a saved reply. Fill in `{name}` yourself before sending its text."""

    title: str
    text: str


class SetSupportTicketPriorityRequest(TypedDict):
    """`urgent` puts a ticket first among those waiting; `normal` clears it."""

    priority: str


class SnoozeSupportTicketRequest(TypedDict):
    """`until` is an ISO 8601 time in the next year."""

    until: str


class MergeSupportTicketRequest(TypedDict):
    """The ticket to keep, which must belong to the same customer."""

    intoTicketUuid: str


class SupportStaffTicket(TypedDict):
    ticketUuid: str
    deskUuid: str
    number: int
    mailboxUuid: str
    sourceSlug: str
    statusSlug: str
    isInternal: bool
    openedAt: str
    lastMessageAt: str
    lastSequence: int
    subject: str
    environmentUuid: NotRequired[str]
    appName: NotRequired[str]
    senderUnverified: NotRequired[bool]
    accountUuid: NotRequired[str]
    accountId: NotRequired[str]
    accountName: NotRequired[str]
    requesterUuid: NotRequired[str]
    requesterName: NotRequired[str]
    requesterEmail: NotRequired[str]
    assigneeUserUuid: NotRequired[str]
    assigneeName: NotRequired[str]
    firstStaffReplyAt: NotRequired[str]
    resolvedAt: NotRequired[str]
    closedAt: NotRequired[str]
    waitingSince: NotRequired[str]
    remindedAt: NotRequired[str]
    hasFailedDelivery: NotRequired[bool]
    priority: NotRequired[str]
    snoozedUntil: NotRequired[str]
    tags: NotRequired[list[SupportTag]]
    mergedInto: NotRequired[SupportTicketRef]


class SupportStaffQueueItem(TypedDict):
    ticket: SupportStaffTicket
    deskName: str
    mailboxName: str
    unreadCount: int
    hasFailedDelivery: NotRequired[bool]
    colleagueViewing: NotRequired[bool]


class ListSupportQueueResponse(TypedDict):
    items: list[SupportStaffQueueItem]
    totalCount: int
    nextCursor: NotRequired[str]
    heldCount: NotRequired[int]
    heldSourceUuid: NotRequired[str]
    heldDeskUuid: NotRequired[str]
    heldReasons: NotRequired[list[SupportHeldReason] | None]


class OpenSupportStaffTicketRequest(TypedDict):
    subject: str
    text: str
    isInternal: NotRequired[bool]
    environmentUuid: NotRequired[str]
    mailboxUuid: NotRequired[str]
    account: NotRequired[SupportAccount]
    user: NotRequired[SupportActorUser]
    links: NotRequired[list[SupportTicketLink]]
    attachmentUuids: NotRequired[list[str]]


class SupportStaffMessage(TypedDict):
    messageUuid: str
    ticketUuid: str
    sequence: int
    kindSlug: str
    authorKind: str
    authorName: str
    sourceSlug: str
    text: str
    createdAt: str
    assistantDrafted: NotRequired[bool]


class SupportStaffTicketEvent(TypedDict):
    eventUuid: str
    eventType: str
    actorKind: str
    actorId: str
    actorName: str
    createdAt: str
    details: NotRequired[dict[str, Any]]


class SupportStaffDraft(TypedDict):
    draftUuid: str
    kindSlug: str
    text: str
    writtenBy: str
    shared: bool
    updatedAt: str


class SupportActiveWriter(TypedDict):
    staffUserUuid: str
    kindSlug: str
    updatedAt: str
    authorName: NotRequired[str]


class SupportDelivery(TypedDict):
    deliveryUuid: str
    ticketUuid: str
    messageUuid: str
    recipientEmail: str
    stateSlug: str
    createdAt: str
    reason: NotRequired[str]
    sentAt: NotRequired[str]
    failedAt: NotRequired[str]


class SupportTicketViewer(TypedDict):
    """Another member of staff who has the ticket open."""

    staffUserUuid: str
    seenAt: str
    name: NotRequired[str]


class SupportReplyRules(TypedDict):
    """What the ticket's channel (`email` or `product`) allows in a public reply."""

    channelSlug: str
    maxTextChars: int
    maxFiles: int
    maxFileBytes: int
    maxTotalFileBytes: int
    stayAfterSend: bool


class SupportStaffMember(TypedDict):
    """One person a ticket can be assigned to."""

    userUuid: str
    name: str
    isYou: bool


class ListSupportStaffResponse(TypedDict):
    items: list[SupportStaffMember]


class SupportQueueSummary(TypedDict):
    """The company's open tickets, counted for the caller."""

    waiting: int
    mine: int
    unassigned: int
    snoozed: int
    unread: int


class SupportQueueLiveGrant(TypedDict):
    """Lets a page hear that the company's tickets changed. It carries no ticket content."""

    channel: str
    token: str
    expiresAt: str


class SupportScheduledReply(TypedDict):
    """A reply that is waiting to be sent."""

    scheduledReplyUuid: str
    ticketUuid: str
    sendAt: str
    text: str
    attachmentUuids: list[str]
    resolve: bool


class SupportStaffTicketDetail(TypedDict):
    ticket: SupportStaffTicket
    participants: list[SupportRequester]
    messages: list[SupportStaffMessage]
    events: list[SupportStaffTicketEvent]
    links: list[SupportTicketLink]
    drafts: list[SupportStaffDraft]
    activeWriters: list[SupportActiveWriter]
    deliveries: list[SupportDelivery]
    attachments: list[SupportAttachment]
    unreadCount: int
    viewers: NotRequired[list[SupportTicketViewer]]
    replyRules: NotRequired[SupportReplyRules]
    mergedFrom: NotRequired[list[SupportTicketRef]]


class ReplySupportStaffTicketRequest(TypedDict):
    text: str
    attachmentUuids: NotRequired[list[str]]
    assistantDrafted: NotRequired[bool]
    expectedLastSequence: NotRequired[int]


class ScheduleSupportStaffReplyRequest(ReplySupportStaffTicketRequest):
    """A public reply, and whether to resolve the ticket once it is sent."""

    resolve: NotRequired[bool]


class AddSupportStaffNoteRequest(TypedDict):
    text: str
    attachmentUuids: NotRequired[list[str]]


class AssignSupportTicketRequest(TypedDict):
    assigneeUserUuid: str | None
    assigneeName: NotRequired[str]


class SaveSupportDraftRequest(TypedDict):
    kindSlug: str
    text: str
    writtenBy: NotRequired[str]


class SupportExportCounts(TypedDict):
    tickets: int
    messages: int
    events: int
    requesters: int
    accounts: int
    files: int


class SupportExportManifest(TypedDict):
    formatVersion: str
    exportedAt: str
    scope: str
    deskUuid: str
    counts: SupportExportCounts
    checksums: dict[str, str]
    accountUuid: NotRequired[str]


class SupportExport(TypedDict):
    exportUuid: str
    deskUuid: str
    status: str
    createdAt: str
    expiresAt: str
    manifest: NotRequired[SupportExportManifest]
    error: NotRequired[str]


class SupportExportDownload(TypedDict):
    """An export written to the caller's writer; ``requestId`` is "" when the server sent none."""

    contentType: str
    byteSize: int
    requestId: str


class SupportError(RequestError):
    """Typed error raised by Support Desk SDK operations."""

    def __init__(
        self,
        message: str,
        *,
        status: int | None = None,
        code: str = "request_failed",
        detail: str = "",
        trace_id: str | None = None,
        retry_after_seconds: int | None = None,
        current_last_sequence: int | None = None,
        newer_messages: list[SupportStaffMessage] | None = None,
    ) -> None:
        super().__init__(
            message,
            status=status,
            code=code,
            reason=detail or message,
            trace_id=trace_id,
        )
        self.detail = detail or message
        self.retry_after_seconds = retry_after_seconds
        self.current_last_sequence = current_last_sequence
        self.newer_messages: list[SupportStaffMessage] = newer_messages or []

    @property
    def unavailable(self) -> bool:
        return self.status is None or self.status >= 500 or self.code == SUPPORT_CODE_UNAVAILABLE


def is_support_unavailable_error(err: BaseException) -> bool:
    """Return True when err is a SupportError reporting an unavailable support service."""
    return isinstance(err, SupportError) and err.unavailable


def support_actor_from_sign_in_token(token: str, expected_environment_uuid: str) -> SupportActor:
    """Decode a verified Custd sign-in JWT into Support account and user, refusing wrong environments."""
    expected_env = expected_environment_uuid.strip()
    if not expected_env:
        raise ValueError("custd support: expected_environment_uuid is required")
    claims = _decode_jwt_payload(token)
    token_env = _first_str_claim(claims, ("env_id", "environment_id", "environmentId"))
    if not token_env:
        raise ValueError("custd support: sign-in token is missing environment claim")
    if token_env.lower() != expected_env.lower():
        raise ValueError(
            f"custd support: sign-in token environment {token_env!r} does not match expected {expected_env!r}"
        )
    account_id = _first_str_claim(claims, ("org_id", "organisation_id", "organization_id", "orgId", "organisationId"))
    if not account_id:
        raise ValueError("custd support: sign-in token is missing organisation/account claim")
    user_id = _first_str_claim(claims, ("user_id", "sub", "userId"))
    if not user_id:
        raise ValueError("custd support: sign-in token is missing user claim")

    account: SupportAccount = {"id": account_id}
    account_name = _first_str_claim(
        claims, ("org_name", "organisation_name", "organization_name", "orgName", "organisationName")
    )
    if account_name:
        account["name"] = account_name

    user: SupportActorUser = {
        "id": user_id,
        "emailVerified": _first_bool_claim(claims, ("email_verified", "emailVerified")),
    }
    user_name = _first_str_claim(claims, ("name", "display_name", "preferred_username"))
    if user_name:
        user["name"] = user_name
    email = _first_str_claim(claims, ("email",))
    if email:
        user["email"] = email

    return {"account": account, "user": user}


class SupportEnvironmentClient:
    """Client-server Support Desk client scoped to a single project environment UUID."""

    def __init__(self, admin: AdminClient, environment_uuid: str) -> None:
        self._admin = admin
        self._env_uuid = _require_id(environment_uuid, "environment_uuid")

    def _path(self, suffix: str) -> str:
        return f"/api/v1/support/environments/{segment(self._env_uuid)}{suffix}"

    def open_ticket(
        self,
        request: OpenSupportTicketRequest,
        *,
        idempotency_key: str,
        options: AdminRequestOptions | None = None,
    ) -> OpenSupportTicketResponse:
        return _wire_decode(
            OpenSupportTicketResponse,
            _support_json(
                self._admin,
                "POST",
                self._path("/tickets"),
                body=dict(request),
                idempotency_key=idempotency_key,
                options=options,
            ),
        )

    def list_tickets(
        self,
        *,
        account_id: str,
        user_id: str | None = None,
        status: str | None = None,
        limit: int | None = None,
        cursor: str | None = None,
        options: AdminRequestOptions | None = None,
    ) -> ListSupportTicketsResponse:
        query: dict[str, QueryValue] = {
            "accountId": _require_id(account_id, "account_id"),
            "userId": user_id,
            "status": status,
            "limit": limit,
            "cursor": cursor,
        }
        return _wire_decode(
            ListSupportTicketsResponse,
            _support_json(self._admin, "GET", self._path("/tickets"), query=query, options=options),
        )

    def get_ticket(
        self,
        ticket_uuid: str,
        account_id: str,
        *,
        user_id: str | None = None,
        options: AdminRequestOptions | None = None,
    ) -> SupportPublicTicketDetail:
        path = self._path(f"/tickets/{segment(_require_id(ticket_uuid, 'ticket_uuid'))}")
        query: dict[str, QueryValue] = {"accountId": _require_id(account_id, "account_id"), "userId": user_id}
        return _wire_decode(
            SupportPublicTicketDetail,
            _support_json(self._admin, "GET", path, query=query, options=options),
        )

    def list_messages(
        self,
        ticket_uuid: str,
        account_id: str,
        *,
        user_id: str | None = None,
        options: AdminRequestOptions | None = None,
    ) -> ListSupportMessagesResponse:
        path = self._path(f"/tickets/{segment(_require_id(ticket_uuid, 'ticket_uuid'))}/messages")
        query: dict[str, QueryValue] = {"accountId": _require_id(account_id, "account_id"), "userId": user_id}
        return _wire_decode(
            ListSupportMessagesResponse,
            _support_json(self._admin, "GET", path, query=query, options=options),
        )

    def add_message(
        self,
        ticket_uuid: str,
        request: AddSupportMessageRequest,
        *,
        idempotency_key: str,
        options: AdminRequestOptions | None = None,
    ) -> SupportPublicMessage:
        path = self._path(f"/tickets/{segment(_require_id(ticket_uuid, 'ticket_uuid'))}/messages")
        return _wire_decode(
            SupportPublicMessage,
            _support_json(
                self._admin,
                "POST",
                path,
                body=dict(request),
                idempotency_key=idempotency_key,
                options=options,
            ),
        )

    def resolve_ticket(
        self,
        ticket_uuid: str,
        request: ResolveSupportTicketRequest,
        *,
        options: AdminRequestOptions | None = None,
    ) -> SupportPublicTicketSummary:
        path = self._path(f"/tickets/{segment(_require_id(ticket_uuid, 'ticket_uuid'))}/resolve")
        return _wire_decode(
            SupportPublicTicketSummary,
            _support_json(self._admin, "POST", path, body=dict(request), options=options),
        )

    def mark_read(
        self,
        ticket_uuid: str,
        request: MarkSupportTicketReadRequest,
        *,
        options: AdminRequestOptions | None = None,
    ) -> None:
        path = self._path(f"/tickets/{segment(_require_id(ticket_uuid, 'ticket_uuid'))}/read")
        _support_exchange(self._admin, "PUT", path, body=dict(request), options=options)

    def upload_attachment(
        self,
        account_id: str,
        filename: str,
        data: bytes,
        *,
        options: AdminRequestOptions | None = None,
    ) -> SupportAttachment:
        boundary, payload = _build_multipart_attachment(
            _require_id(account_id, "account_id"), _require_id(filename, "filename"), data
        )
        raw = _support_exchange(
            self._admin,
            "POST",
            self._path("/attachments"),
            body=payload,
            headers={"Content-Type": f"multipart/form-data; boundary={boundary}"},
            options=options,
        )
        return _wire_decode(SupportAttachment, _decode_json_body(raw.get("body")))

    def create_attachment_link(
        self,
        attachment_uuid: str,
        request: CreateSupportDownloadLinkInput,
        *,
        options: AdminRequestOptions | None = None,
    ) -> SupportDownloadLink:
        path = self._path(f"/attachments/{segment(_require_id(attachment_uuid, 'attachment_uuid'))}/link")
        return _wire_decode(
            SupportDownloadLink,
            _support_json(self._admin, "POST", path, body=dict(request), options=options),
        )

    def export_account(self, account_id: str) -> bytes:
        path = self._path(f"/accounts/{segment(_require_id(account_id, 'account_id'))}/export")
        archive = io.BytesIO()
        _support_download(self._admin, path, archive)
        return archive.getvalue()

    def erase_account(
        self,
        account_id: str,
        *,
        options: AdminRequestOptions | None = None,
    ) -> SupportErasureSummary:
        path = self._path(f"/accounts/{segment(_require_id(account_id, 'account_id'))}")
        return _wire_decode(
            SupportErasureSummary,
            _support_json(self._admin, "DELETE", path, options=options),
        )

    def anonymise_requester(
        self,
        requester_id: str,
        *,
        options: AdminRequestOptions | None = None,
    ) -> SupportRequester:
        path = self._path(f"/requesters/{segment(_require_id(requester_id, 'requester_id'))}/anonymise")
        return _wire_decode(
            SupportRequester,
            _support_json(self._admin, "POST", path, options=options),
        )


class SupportClient:
    """Staff and administrator Support Desk client, plus environment-scoped factory."""

    def __init__(self, admin: AdminClient) -> None:
        self._admin = admin

    def environment(self, environment_uuid: str) -> SupportEnvironmentClient:
        """Return a client-server Support client keyed to one project environment UUID."""
        return SupportEnvironmentClient(self._admin, environment_uuid)

    def list_desks(self, *, options: AdminRequestOptions | None = None) -> ListSupportDesksResponse:
        return _wire_decode(
            ListSupportDesksResponse,
            _support_json(self._admin, "GET", "/api/v1/support/desks", options=options),
        )

    def create_desk(
        self,
        request: CreateSupportDeskRequest,
        *,
        options: AdminRequestOptions | None = None,
    ) -> CreateSupportDeskResponse:
        return _wire_decode(
            CreateSupportDeskResponse,
            _support_json(self._admin, "POST", "/api/v1/support/desks", body=dict(request), options=options),
        )

    def list_queue(
        self,
        *,
        view: str | None = None,
        status: str | None = None,
        desk_uuid: str | None = None,
        environment_uuid: str | None = None,
        mailbox_uuid: str | None = None,
        source: str | None = None,
        query: str | None = None,
        error_uuid: str | None = None,
        tag: str | None = None,
        merge_for: str | None = None,
        limit: int | None = None,
        cursor: str | None = None,
        options: AdminRequestOptions | None = None,
    ) -> ListSupportQueueResponse:
        params: dict[str, QueryValue] = {
            "view": view,
            "status": status,
            "deskUuid": desk_uuid,
            "environmentUuid": environment_uuid,
            "mailboxUuid": mailbox_uuid,
            "source": source,
            "q": query,
            "errorUuid": error_uuid,
            "tag": tag,
            "mergeFor": merge_for,
            "limit": limit,
            "cursor": cursor,
        }
        return _wire_decode(
            ListSupportQueueResponse,
            _support_json(self._admin, "GET", "/api/v1/support/queue", query=params, options=options),
        )

    def get_desk_settings(self, desk_uuid: str, *, options: AdminRequestOptions | None = None) -> SupportDeskSettings:
        return _wire_decode(
            SupportDeskSettings,
            _support_json(self._admin, "GET", f"{_desk_path(desk_uuid)}/settings", options=options),
        )

    def update_desk_settings(
        self,
        desk_uuid: str,
        request: UpdateSupportDeskSettingsInput,
        *,
        options: AdminRequestOptions | None = None,
    ) -> SupportDeskSettings:
        return _wire_decode(
            SupportDeskSettings,
            _support_json(self._admin, "PUT", f"{_desk_path(desk_uuid)}/settings", body=dict(request), options=options),
        )

    def get_desk_status(self, desk_uuid: str, *, options: AdminRequestOptions | None = None) -> SupportDeskStatus:
        return _wire_decode(
            SupportDeskStatus,
            _support_json(self._admin, "GET", f"{_desk_path(desk_uuid)}/status", options=options),
        )

    def list_staff(self, *, options: AdminRequestOptions | None = None) -> ListSupportStaffResponse:
        """Everyone in the company a ticket can be assigned to."""
        return _wire_decode(
            ListSupportStaffResponse, _support_json(self._admin, "GET", "/api/v1/support/staff", options=options)
        )

    def get_queue_summary(self, *, options: AdminRequestOptions | None = None) -> SupportQueueSummary:
        return _wire_decode(
            SupportQueueSummary, _support_json(self._admin, "GET", "/api/v1/support/queue/summary", options=options)
        )

    def create_queue_live_grant(self, *, options: AdminRequestOptions | None = None) -> SupportQueueLiveGrant:
        """A short-lived grant to watch the company's tickets for changes."""
        return _wire_decode(
            SupportQueueLiveGrant,
            _support_json(self._admin, "POST", "/api/v1/support/queue/live-grant", options=options),
        )

    def list_ticket_email_staff(self, *, options: AdminRequestOptions | None = None) -> SupportTicketEmailStaff:
        """List who can get emails about new and unassigned tickets, and whether each person does."""
        return _wire_decode(
            SupportTicketEmailStaff,
            _support_json(self._admin, "GET", "/api/v1/support/ticket-emails/staff", options=options),
        )

    def set_ticket_email_staff(
        self, user_uuid: str, enabled: bool, *, options: AdminRequestOptions | None = None
    ) -> SupportTicketEmailStaff:
        """Turn emails about new and unassigned tickets on or off for one person."""
        return _wire_decode(
            SupportTicketEmailStaff,
            _support_json(
                self._admin,
                "PUT",
                f"/api/v1/support/ticket-emails/staff/{segment(_require_id(user_uuid, 'user_uuid'))}",
                body={"enabled": enabled},
                options=options,
            ),
        )

    def list_desk_environments(
        self, desk_uuid: str, *, options: AdminRequestOptions | None = None
    ) -> ListSupportDeskEnvironmentsResponse:
        return _wire_decode(
            ListSupportDeskEnvironmentsResponse,
            _support_json(self._admin, "GET", f"{_desk_path(desk_uuid)}/environments", options=options),
        )

    def connect_desk_environment(
        self,
        desk_uuid: str,
        environment_uuid: str,
        request: ConnectSupportDeskEnvironmentRequest | None = None,
        *,
        options: AdminRequestOptions | None = None,
    ) -> SupportDeskEnvironment:
        env = segment(_require_id(environment_uuid, "environment_uuid"))
        path = f"{_desk_path(desk_uuid)}/environments/{env}"
        return _wire_decode(
            SupportDeskEnvironment,
            _support_json(self._admin, "PUT", path, body=dict(request or {}), options=options),
        )

    def disconnect_desk_environment(
        self, desk_uuid: str, environment_uuid: str, *, options: AdminRequestOptions | None = None
    ) -> None:
        env = segment(_require_id(environment_uuid, "environment_uuid"))
        path = f"{_desk_path(desk_uuid)}/environments/{env}"
        _support_exchange(self._admin, "DELETE", path, options=options)

    def list_mailboxes(
        self, desk_uuid: str, *, options: AdminRequestOptions | None = None
    ) -> ListSupportMailboxesResponse:
        return _wire_decode(
            ListSupportMailboxesResponse,
            _support_json(self._admin, "GET", f"{_desk_path(desk_uuid)}/mailboxes", options=options),
        )

    def create_mailbox(
        self,
        desk_uuid: str,
        request: CreateSupportMailboxRequest,
        *,
        options: AdminRequestOptions | None = None,
    ) -> SupportMailbox:
        return _wire_decode(
            SupportMailbox,
            _support_json(
                self._admin, "POST", f"{_desk_path(desk_uuid)}/mailboxes", body=dict(request), options=options
            ),
        )

    def update_mailbox(
        self,
        desk_uuid: str,
        mailbox_uuid: str,
        request: UpdateSupportMailboxRequest,
        *,
        options: AdminRequestOptions | None = None,
    ) -> SupportMailbox:
        path = f"{_desk_path(desk_uuid)}/mailboxes/{segment(_require_id(mailbox_uuid, 'mailbox_uuid'))}"
        return _wire_decode(
            SupportMailbox,
            _support_json(self._admin, "PATCH", path, body=dict(request), options=options),
        )

    def add_mailbox_source(
        self,
        desk_uuid: str,
        mailbox_uuid: str,
        request: AddSupportMailboxSourceRequest | None = None,
        *,
        options: AdminRequestOptions | None = None,
    ) -> SupportMailboxSource:
        mailbox = segment(_require_id(mailbox_uuid, "mailbox_uuid"))
        path = f"{_desk_path(desk_uuid)}/mailboxes/{mailbox}/sources"
        return _wire_decode(
            SupportMailboxSource,
            _support_json(self._admin, "POST", path, body=dict(request or {}), options=options),
        )

    def delete_mailbox_source(
        self, desk_uuid: str, source_uuid: str, *, options: AdminRequestOptions | None = None
    ) -> None:
        source = segment(_require_id(source_uuid, "source_uuid"))
        path = f"{_desk_path(desk_uuid)}/sources/{source}"
        _support_exchange(self._admin, "DELETE", path, options=options)

    def test_mailbox_source(
        self,
        desk_uuid: str,
        source_uuid: str,
        request: TestSupportMailboxSourceRequest,
        *,
        options: AdminRequestOptions | None = None,
    ) -> TestSupportMailboxSourceResponse:
        source = segment(_require_id(source_uuid, "source_uuid"))
        path = f"{_desk_path(desk_uuid)}/sources/{source}/test"
        return _wire_decode(
            TestSupportMailboxSourceResponse,
            _support_json(self._admin, "POST", path, body=dict(request), options=options),
        )

    def open_held_mailbox_mail(
        self, desk_uuid: str, source_uuid: str, *, options: AdminRequestOptions | None = None
    ) -> OpenHeldSupportMailboxMailResponse:
        source = segment(_require_id(source_uuid, "source_uuid"))
        path = f"{_desk_path(desk_uuid)}/sources/{source}/open-held"
        return _wire_decode(
            OpenHeldSupportMailboxMailResponse,
            _support_json(self._admin, "POST", path, options=options),
        )

    def open_staff_ticket(
        self,
        desk_uuid: str,
        request: OpenSupportStaffTicketRequest,
        *,
        idempotency_key: str,
        options: AdminRequestOptions | None = None,
    ) -> OpenSupportTicketResponse:
        return _wire_decode(
            OpenSupportTicketResponse,
            _support_json(
                self._admin,
                "POST",
                f"{_desk_path(desk_uuid)}/staff/tickets",
                body=dict(request),
                idempotency_key=idempotency_key,
                options=options,
            ),
        )

    def get_staff_ticket(
        self, desk_uuid: str, ticket_uuid: str, *, options: AdminRequestOptions | None = None
    ) -> SupportStaffTicketDetail:
        path = f"{_desk_path(desk_uuid)}/staff/tickets/{segment(_require_id(ticket_uuid, 'ticket_uuid'))}"
        return _wire_decode(
            SupportStaffTicketDetail,
            _support_json(self._admin, "GET", path, options=options),
        )

    def reply_staff_ticket(
        self,
        desk_uuid: str,
        ticket_uuid: str,
        request: ReplySupportStaffTicketRequest,
        *,
        idempotency_key: str,
        options: AdminRequestOptions | None = None,
    ) -> SupportStaffMessage:
        path = f"{_desk_path(desk_uuid)}/staff/tickets/{segment(_require_id(ticket_uuid, 'ticket_uuid'))}/replies"
        return _wire_decode(
            SupportStaffMessage,
            _support_json(
                self._admin,
                "POST",
                path,
                body=dict(request),
                idempotency_key=idempotency_key,
                options=options,
            ),
        )

    def add_staff_note(
        self,
        desk_uuid: str,
        ticket_uuid: str,
        request: AddSupportStaffNoteRequest,
        *,
        idempotency_key: str,
        options: AdminRequestOptions | None = None,
    ) -> SupportStaffMessage:
        path = f"{_desk_path(desk_uuid)}/staff/tickets/{segment(_require_id(ticket_uuid, 'ticket_uuid'))}/notes"
        return _wire_decode(
            SupportStaffMessage,
            _support_json(
                self._admin,
                "POST",
                path,
                body=dict(request),
                idempotency_key=idempotency_key,
                options=options,
            ),
        )

    def assign_ticket(
        self,
        desk_uuid: str,
        ticket_uuid: str,
        request: AssignSupportTicketRequest,
        *,
        options: AdminRequestOptions | None = None,
    ) -> SupportStaffTicket:
        path = f"{_desk_path(desk_uuid)}/staff/tickets/{segment(_require_id(ticket_uuid, 'ticket_uuid'))}/assignee"
        return _wire_decode(
            SupportStaffTicket,
            _support_json(self._admin, "PUT", path, body=dict(request), options=options),
        )

    def resolve_staff_ticket(
        self, desk_uuid: str, ticket_uuid: str, *, options: AdminRequestOptions | None = None
    ) -> SupportStaffTicket:
        path = f"{_desk_path(desk_uuid)}/staff/tickets/{segment(_require_id(ticket_uuid, 'ticket_uuid'))}/resolve"
        return _wire_decode(
            SupportStaffTicket,
            _support_json(self._admin, "POST", path, options=options),
        )

    def reopen_staff_ticket(
        self, desk_uuid: str, ticket_uuid: str, *, options: AdminRequestOptions | None = None
    ) -> SupportStaffTicket:
        """Opens a resolved ticket again, such as one resolved by mistake."""
        path = f"{_desk_path(desk_uuid)}/staff/tickets/{segment(_require_id(ticket_uuid, 'ticket_uuid'))}/reopen"
        return _wire_decode(
            SupportStaffTicket,
            _support_json(self._admin, "POST", path, options=options),
        )

    def schedule_staff_reply(
        self,
        desk_uuid: str,
        ticket_uuid: str,
        request: ScheduleSupportStaffReplyRequest,
        *,
        idempotency_key: str,
        options: AdminRequestOptions | None = None,
    ) -> SupportScheduledReply:
        """Sends a public reply after a few seconds. Until then `cancel_scheduled_reply` takes it back."""
        ticket = segment(_require_id(ticket_uuid, "ticket_uuid"))
        path = f"{_desk_path(desk_uuid)}/staff/tickets/{ticket}/scheduled-replies"
        return _wire_decode(
            SupportScheduledReply,
            _support_json(
                self._admin,
                "POST",
                path,
                body=dict(request),
                idempotency_key=idempotency_key,
                options=options,
            ),
        )

    def cancel_scheduled_reply(
        self,
        desk_uuid: str,
        ticket_uuid: str,
        scheduled_reply_uuid: str,
        *,
        options: AdminRequestOptions | None = None,
    ) -> SupportScheduledReply:
        """Takes back a reply that has not been sent and returns its words."""
        ticket = segment(_require_id(ticket_uuid, "ticket_uuid"))
        reply = segment(_require_id(scheduled_reply_uuid, "scheduled_reply_uuid"))
        path = f"{_desk_path(desk_uuid)}/staff/tickets/{ticket}/scheduled-replies/{reply}"
        return _wire_decode(SupportScheduledReply, _support_json(self._admin, "DELETE", path, options=options))

    def list_tags(
        self,
        desk_uuid: str,
        *,
        options: AdminRequestOptions | None = None,
    ) -> ListSupportTagsResponse:
        return _wire_decode(
            ListSupportTagsResponse, _support_json(self._admin, "GET", f"{_desk_path(desk_uuid)}/tags", options=options)
        )

    def rename_tag(
        self,
        desk_uuid: str,
        tag_uuid: str,
        request: RenameSupportTagRequest,
        *,
        options: AdminRequestOptions | None = None,
    ) -> SupportDeskTag:
        """Renames a tag on every ticket that has it."""
        return _wire_decode(
            SupportDeskTag,
            _support_json(self._admin, "PATCH", _tag_path(desk_uuid, tag_uuid), body=dict(request), options=options),
        )

    def delete_tag(
        self,
        desk_uuid: str,
        tag_uuid: str,
        *,
        options: AdminRequestOptions | None = None,
    ) -> None:
        """Takes a tag off every ticket and removes it."""
        _support_exchange(self._admin, "DELETE", _tag_path(desk_uuid, tag_uuid), options=options)

    def change_ticket_tags(
        self,
        desk_uuid: str,
        ticket_uuid: str,
        request: ChangeSupportTicketTagsRequest,
        *,
        options: AdminRequestOptions | None = None,
    ) -> SupportTicketTagsResponse:
        return _wire_decode(
            SupportTicketTagsResponse,
            _support_json(
                self._admin,
                "POST",
                f"{_staff_ticket_path(desk_uuid, ticket_uuid)}/tags",
                body=dict(request),
                options=options,
            ),
        )

    def list_saved_replies(
        self,
        desk_uuid: str,
        *,
        options: AdminRequestOptions | None = None,
    ) -> ListSupportSavedRepliesResponse:
        return _wire_decode(
            ListSupportSavedRepliesResponse,
            _support_json(self._admin, "GET", f"{_desk_path(desk_uuid)}/saved-replies", options=options),
        )

    def create_saved_reply(
        self,
        desk_uuid: str,
        request: SupportSavedReplyRequest,
        *,
        options: AdminRequestOptions | None = None,
    ) -> SupportSavedReply:
        return _wire_decode(
            SupportSavedReply,
            _support_json(
                self._admin, "POST", f"{_desk_path(desk_uuid)}/saved-replies", body=dict(request), options=options
            ),
        )

    def update_saved_reply(
        self,
        desk_uuid: str,
        saved_reply_uuid: str,
        request: SupportSavedReplyRequest,
        *,
        options: AdminRequestOptions | None = None,
    ) -> SupportSavedReply:
        return _wire_decode(
            SupportSavedReply,
            _support_json(
                self._admin,
                "PATCH",
                _saved_reply_path(desk_uuid, saved_reply_uuid),
                body=dict(request),
                options=options,
            ),
        )

    def delete_saved_reply(
        self,
        desk_uuid: str,
        saved_reply_uuid: str,
        *,
        options: AdminRequestOptions | None = None,
    ) -> None:
        """Removes a saved reply. Messages sent with it stay."""
        _support_exchange(self._admin, "DELETE", _saved_reply_path(desk_uuid, saved_reply_uuid), options=options)

    def set_ticket_priority(
        self,
        desk_uuid: str,
        ticket_uuid: str,
        request: SetSupportTicketPriorityRequest,
        *,
        options: AdminRequestOptions | None = None,
    ) -> SupportStaffTicket:
        """Marks a ticket `urgent` or `normal`. The customer is not told."""
        return _wire_decode(
            SupportStaffTicket,
            _support_json(
                self._admin,
                "PUT",
                f"{_staff_ticket_path(desk_uuid, ticket_uuid)}/priority",
                body=dict(request),
                options=options,
            ),
        )

    def snooze_ticket(
        self,
        desk_uuid: str,
        ticket_uuid: str,
        request: SnoozeSupportTicketRequest,
        *,
        options: AdminRequestOptions | None = None,
    ) -> SupportStaffTicket:
        """Takes a waiting ticket out of sight until a time, or until the customer writes."""
        return _wire_decode(
            SupportStaffTicket,
            _support_json(
                self._admin,
                "PUT",
                f"{_staff_ticket_path(desk_uuid, ticket_uuid)}/snooze",
                body=dict(request),
                options=options,
            ),
        )

    def wake_ticket(
        self,
        desk_uuid: str,
        ticket_uuid: str,
        *,
        options: AdminRequestOptions | None = None,
    ) -> SupportStaffTicket:
        """Brings a snoozed ticket back now."""
        return _wire_decode(
            SupportStaffTicket,
            _support_json(
                self._admin, "DELETE", f"{_staff_ticket_path(desk_uuid, ticket_uuid)}/snooze", options=options
            ),
        )

    def merge_ticket(
        self,
        desk_uuid: str,
        ticket_uuid: str,
        request: MergeSupportTicketRequest,
        *,
        options: AdminRequestOptions | None = None,
    ) -> SupportStaffTicket:
        """Resolves this ticket and sends everything that arrives for it later to the ticket that is kept."""
        return _wire_decode(
            SupportStaffTicket,
            _support_json(
                self._admin,
                "POST",
                f"{_staff_ticket_path(desk_uuid, ticket_uuid)}/merge",
                body=dict(request),
                options=options,
            ),
        )

    def unmerge_ticket(
        self,
        desk_uuid: str,
        ticket_uuid: str,
        *,
        options: AdminRequestOptions | None = None,
    ) -> SupportStaffTicket:
        """Undoes a merge. Messages that already reached the kept ticket stay there."""
        return _wire_decode(
            SupportStaffTicket,
            _support_json(
                self._admin, "POST", f"{_staff_ticket_path(desk_uuid, ticket_uuid)}/unmerge", options=options
            ),
        )

    def save_draft(
        self,
        desk_uuid: str,
        ticket_uuid: str,
        request: SaveSupportDraftRequest,
        *,
        options: AdminRequestOptions | None = None,
    ) -> SupportStaffDraft:
        path = f"{_desk_path(desk_uuid)}/staff/tickets/{segment(_require_id(ticket_uuid, 'ticket_uuid'))}/draft"
        return _wire_decode(
            SupportStaffDraft,
            _support_json(self._admin, "PUT", path, body=dict(request), options=options),
        )

    def delete_draft(
        self,
        desk_uuid: str,
        ticket_uuid: str,
        *,
        kind: str | None = None,
        options: AdminRequestOptions | None = None,
    ) -> None:
        path = f"{_desk_path(desk_uuid)}/staff/tickets/{segment(_require_id(ticket_uuid, 'ticket_uuid'))}/draft"
        _support_exchange(self._admin, "DELETE", path, query={"kind": kind}, options=options)

    def add_ticket_link(
        self,
        desk_uuid: str,
        ticket_uuid: str,
        request: AddSupportTicketLinkRequest,
        *,
        options: AdminRequestOptions | None = None,
    ) -> SupportTicketLink:
        ticket = segment(_require_id(ticket_uuid, "ticket_uuid"))
        path = f"{_desk_path(desk_uuid)}/staff/tickets/{ticket}/links"
        return _wire_decode(
            SupportTicketLink,
            _support_json(self._admin, "POST", path, body=dict(request), options=options),
        )

    def delete_ticket_link(
        self,
        desk_uuid: str,
        ticket_uuid: str,
        link_uuid: str,
        *,
        options: AdminRequestOptions | None = None,
    ) -> None:
        ticket = segment(_require_id(ticket_uuid, "ticket_uuid"))
        link = segment(_require_id(link_uuid, "link_uuid"))
        path = f"{_desk_path(desk_uuid)}/staff/tickets/{ticket}/links/{link}"
        _support_exchange(self._admin, "DELETE", path, options=options)

    def move_ticket_mailbox(
        self,
        desk_uuid: str,
        ticket_uuid: str,
        request: MoveSupportTicketMailboxRequest,
        *,
        options: AdminRequestOptions | None = None,
    ) -> SupportStaffTicket:
        ticket = segment(_require_id(ticket_uuid, "ticket_uuid"))
        path = f"{_desk_path(desk_uuid)}/staff/tickets/{ticket}/mailbox"
        return _wire_decode(
            SupportStaffTicket,
            _support_json(self._admin, "PUT", path, body=dict(request), options=options),
        )

    def link_ticket_account(
        self,
        desk_uuid: str,
        ticket_uuid: str,
        request: LinkSupportTicketAccountRequest,
        *,
        options: AdminRequestOptions | None = None,
    ) -> SupportStaffTicket:
        ticket = segment(_require_id(ticket_uuid, "ticket_uuid"))
        path = f"{_desk_path(desk_uuid)}/staff/tickets/{ticket}/account"
        return _wire_decode(
            SupportStaffTicket,
            _support_json(self._admin, "PUT", path, body=dict(request), options=options),
        )

    def upload_staff_attachment(
        self,
        desk_uuid: str,
        filename: str,
        data: bytes,
        *,
        options: AdminRequestOptions | None = None,
    ) -> SupportAttachment:
        boundary, payload = _build_multipart_attachment(None, _require_id(filename, "filename"), data)
        raw = _support_exchange(
            self._admin,
            "POST",
            f"{_desk_path(desk_uuid)}/staff/attachments",
            body=payload,
            headers={"Content-Type": f"multipart/form-data; boundary={boundary}"},
            options=options,
        )
        return _wire_decode(SupportAttachment, _decode_json_body(raw.get("body")))

    def create_staff_attachment_link(
        self,
        desk_uuid: str,
        attachment_uuid: str,
        request: CreateSupportDownloadLinkInput,
        *,
        options: AdminRequestOptions | None = None,
    ) -> SupportDownloadLink:
        attachment = segment(_require_id(attachment_uuid, "attachment_uuid"))
        path = f"{_desk_path(desk_uuid)}/staff/attachments/{attachment}/link"
        return _wire_decode(
            SupportDownloadLink,
            _support_json(self._admin, "POST", path, body=dict(request), options=options),
        )

    def search_requesters(
        self,
        desk_uuid: str,
        *,
        email: str | None = None,
        options: AdminRequestOptions | None = None,
    ) -> ListSupportRequestersResponse:
        path = f"{_desk_path(desk_uuid)}/staff/requesters"
        return _wire_decode(
            ListSupportRequestersResponse,
            _support_json(self._admin, "GET", path, query={"email": email}, options=options),
        )

    def anonymise_staff_requester(
        self,
        desk_uuid: str,
        requester_uuid: str,
        *,
        options: AdminRequestOptions | None = None,
    ) -> SupportRequester:
        requester = segment(_require_id(requester_uuid, "requester_uuid"))
        path = f"{_desk_path(desk_uuid)}/staff/requesters/{requester}/anonymise"
        return _wire_decode(
            SupportRequester,
            _support_json(self._admin, "POST", path, options=options),
        )

    def erase_staff_account(
        self,
        desk_uuid: str,
        account_uuid: str,
        *,
        options: AdminRequestOptions | None = None,
    ) -> SupportErasureSummary:
        account = segment(_require_id(account_uuid, "account_uuid"))
        path = f"{_desk_path(desk_uuid)}/staff/accounts/{account}"
        return _wire_decode(
            SupportErasureSummary,
            _support_json(self._admin, "DELETE", path, options=options),
        )

    def retry_delivery(
        self, desk_uuid: str, delivery_uuid: str, *, options: AdminRequestOptions | None = None
    ) -> SupportDelivery:
        delivery = segment(_require_id(delivery_uuid, "delivery_uuid"))
        path = f"{_desk_path(desk_uuid)}/staff/deliveries/{delivery}/retry"
        return _wire_decode(
            SupportDelivery,
            _support_json(self._admin, "POST", path, options=options),
        )

    def create_export(self, desk_uuid: str, *, options: AdminRequestOptions | None = None) -> SupportExport:
        return _wire_decode(
            SupportExport,
            _support_json(self._admin, "POST", f"{_desk_path(desk_uuid)}/exports", options=options),
        )

    def get_export(
        self, desk_uuid: str, export_uuid: str, *, options: AdminRequestOptions | None = None
    ) -> SupportExport:
        path = f"{_desk_path(desk_uuid)}/exports/{segment(_require_id(export_uuid, 'export_uuid'))}"
        return _wire_decode(
            SupportExport,
            _support_json(self._admin, "GET", path, options=options),
        )

    def download_export(self, desk_uuid: str, export_uuid: str, writer: BinaryWriter) -> SupportExportDownload:
        """Stream the zip archive of a ready desk export into ``writer`` as it arrives.

        On an error ``writer`` may hold part of the archive, which the caller must discard.
        """
        path = f"{_desk_path(desk_uuid)}/exports/{segment(_require_id(export_uuid, 'export_uuid'))}?download=true"
        return _support_download(self._admin, path, writer)


def download_support_attachment_by_token(
    api_base_url: str,
    token: str,
    *,
    timeout: float = 15.0,
    transport: AdminTransport | None = None,
) -> bytes:
    """Download a support attachment using a signed expiring download token."""
    base = api_base_url.rstrip("/")
    assert_secure_or_local_http(base, "api_base_url")
    safe_token = segment(_require_id(token, "token"))
    path = f"/api/v1/support/downloads/{safe_token}"
    try:
        result = (transport or default_admin_transport)("GET", base + path, None, {"X-Custd-Sdk": IDENTITY}, timeout)
    except Exception as exc:
        if isinstance(exc, SupportError):
            raise
        raise _support_unavailable(exc) from exc
    status = int(result["status"])
    if status >= 400:
        raise _build_support_error(status, result.get("body"), result.get("headers"))
    body = result.get("body")
    if isinstance(body, bytes):
        return body
    if isinstance(body, str):
        return body.encode("latin-1")
    return b""


def _require_id(value: str, label: str) -> str:
    trimmed = value.strip()
    if not trimmed:
        raise ValueError(f"custd support: {label} is required")
    return trimmed


def _desk_path(desk_uuid: str) -> str:
    return f"/api/v1/support/desks/{segment(_require_id(desk_uuid, 'desk_uuid'))}"


def _staff_ticket_path(desk_uuid: str, ticket_uuid: str) -> str:
    return f"{_desk_path(desk_uuid)}/staff/tickets/{segment(_require_id(ticket_uuid, 'ticket_uuid'))}"


def _tag_path(desk_uuid: str, tag_uuid: str) -> str:
    return f"{_desk_path(desk_uuid)}/tags/{segment(_require_id(tag_uuid, 'tag_uuid'))}"


def _saved_reply_path(desk_uuid: str, saved_reply_uuid: str) -> str:
    return f"{_desk_path(desk_uuid)}/saved-replies/{segment(_require_id(saved_reply_uuid, 'saved_reply_uuid'))}"


def _support_unavailable(cause: Exception) -> SupportError:
    return SupportError(
        f"custd support: request failed: {cause}",
        status=None,
        code=SUPPORT_CODE_UNAVAILABLE,
        detail=str(cause),
    )


def _support_download(admin: AdminClient, path: str, writer: BinaryWriter) -> SupportExportDownload:
    """Stream a support file into ``writer``, raising a refusal or a broken download as SupportError."""
    try:
        stream = admin.stream(path)
        if stream.status >= 400:
            raise _build_support_error(stream.status, read_refusal(stream), stream.headers)
        try:
            written, _ = copy_stream(stream, writer)
        finally:
            stream.body.close()
    except SupportError:
        raise
    except Exception as exc:
        raise _support_unavailable(exc) from exc
    declared = stream.headers.get("content-length", "").strip()
    if declared.isdigit() and int(declared) != written:
        raise _support_unavailable(ValueError("the export download ended early"))
    return {
        "contentType": stream.headers.get("content-type", ""),
        "byteSize": written,
        "requestId": stream.headers.get(REQUEST_ID_HEADER, ""),
    }


def _support_exchange(
    admin: Caller,
    method: str,
    path: str,
    *,
    query: Mapping[str, QueryValue] | None = None,
    body: dict[str, Any] | bytes | None = None,
    idempotency_key: str | None = None,
    headers: Mapping[str, str] | None = None,
    options: AdminRequestOptions | None = None,
) -> dict[str, Any]:
    sent_headers = dict(headers or {})
    if idempotency_key is not None and idempotency_key.strip():
        sent_headers["Idempotency-Key"] = idempotency_key.strip()
    try:
        result = admin.exchange(
            method,
            path + query_string(query),
            body=body,
            options=options,
            headers=sent_headers,
        )
    except Exception as exc:
        if isinstance(exc, SupportError):
            raise
        raise _support_unavailable(exc) from exc
    status = int(result["status"])
    if status >= 400:
        raise _build_support_error(status, result.get("body"), result.get("headers"))
    return result


def _support_json(
    admin: Caller,
    method: str,
    path: str,
    *,
    query: Mapping[str, QueryValue] | None = None,
    body: dict[str, Any] | None = None,
    idempotency_key: str | None = None,
    headers: Mapping[str, str] | None = None,
    options: AdminRequestOptions | None = None,
) -> object:
    result = _support_exchange(
        admin,
        method,
        path,
        query=query,
        body=body,
        idempotency_key=idempotency_key,
        headers=headers,
        options=options,
    )
    return _decode_json_body(result.get("body"))


def _decode_json_body(body: object) -> object:
    if body in (None, "", b""):
        return None
    if isinstance(body, bytes):
        return json.loads(body.decode("utf-8"))
    if isinstance(body, str):
        return json.loads(body)
    return body


def _build_support_error(status: int, body: object, headers: object) -> SupportError:
    parsed: dict[str, Any] | None = None
    try:
        decoded = _decode_json_body(body)
        if isinstance(decoded, dict):
            parsed = decoded
    except Exception:
        parsed = None

    code = SUPPORT_CODE_UNAVAILABLE if status >= 500 else "request_failed"
    detail = f"HTTP {status}"
    trace_id: str | None = None
    current_last_sequence: int | None = None
    newer_messages: list[SupportStaffMessage] = []

    if parsed is not None:
        raw_code = parsed.get("code")
        if isinstance(raw_code, str) and raw_code.strip():
            code = raw_code.strip()
        raw_detail = parsed.get("detail") or parsed.get("title")
        if isinstance(raw_detail, str) and raw_detail.strip():
            detail = raw_detail.strip()
        raw_trace = parsed.get("traceId")
        if isinstance(raw_trace, str) and raw_trace.strip():
            trace_id = raw_trace.strip()
        raw_seq = parsed.get("currentLastSequence")
        if isinstance(raw_seq, int):
            current_last_sequence = raw_seq
        raw_msgs = parsed.get("newerMessages")
        if isinstance(raw_msgs, list):
            newer_messages = cast(list[SupportStaffMessage], raw_msgs)

    retry_after_seconds: int | None = None
    if isinstance(headers, Mapping):
        for k, v in headers.items():
            if str(k).lower() == "retry-after":
                try:
                    val = int(str(v).strip())
                    if val > 0:
                        retry_after_seconds = val
                except ValueError:
                    pass
                break

    return SupportError(
        f"custd support: {detail} [code={code}]",
        status=status,
        code=code,
        detail=detail,
        trace_id=trace_id,
        retry_after_seconds=retry_after_seconds,
        current_last_sequence=current_last_sequence,
        newer_messages=newer_messages,
    )


def _build_multipart_attachment(account_id: str | None, filename: str, data: bytes) -> tuple[str, bytes]:
    boundary = f"custd-support-{uuid.uuid4().hex}"
    safe_name = filename.replace('"', "_").replace("\r", "_").replace("\n", "_")
    account_part = ""
    if account_id is not None:
        account_part = f'--{boundary}\r\nContent-Disposition: form-data; name="accountId"\r\n\r\n{account_id}\r\n'
    head = (
        f"{account_part}"
        f"--{boundary}\r\n"
        f'Content-Disposition: form-data; name="file"; filename="{safe_name}"\r\n'
        f"Content-Type: application/octet-stream\r\n\r\n"
    ).encode()
    tail = f"\r\n--{boundary}--\r\n".encode()
    return boundary, head + data + tail


def _decode_jwt_payload(raw: str) -> dict[str, Any]:
    trimmed = raw.strip()
    if trimmed.lower().startswith("bearer "):
        trimmed = trimmed[7:].strip()
    parts = trimmed.split(".")
    if len(parts) != 3 or not all(parts):
        raise ValueError("custd support: sign-in token must be a compact JWT")
    padded = parts[1] + "=" * ((4 - (len(parts[1]) % 4)) % 4)
    try:
        payload_bytes = base64.urlsafe_b64decode(padded.encode("ascii"))
        parsed = json.loads(payload_bytes.decode("utf-8"))
    except Exception as exc:
        raise ValueError(f"custd support: invalid sign-in token payload: {exc}") from exc
    if not isinstance(parsed, dict):
        raise ValueError("custd support: sign-in token payload must be a JSON object")
    return parsed


def _first_str_claim(claims: Mapping[str, Any], keys: tuple[str, ...]) -> str:
    for key in keys:
        val = claims.get(key)
        if isinstance(val, str) and val.strip():
            return val.strip()
    return ""


def _first_bool_claim(claims: Mapping[str, Any], keys: tuple[str, ...]) -> bool:
    for key in keys:
        val = claims.get(key)
        if isinstance(val, bool):
            return val
    return False

"""Custd's own help tickets for the signed-in company (``client.account_help``).

Every call needs a signed-in company member. Custd resolves the company and the user from the
credential, so no call names either. A ``RequestError`` with status 503 and code
``help_unavailable`` means this Custd has no help desk configured.
"""

from __future__ import annotations

from typing import Literal, NotRequired, TypedDict

from ._wire import decode, request
from .client import AdminClient, AdminRequestOptions, quote_path
from .support import (
    ListSupportTicketsResponse,
    OpenSupportTicketResponse,
    SupportPublicTicketSummary,
    SupportRequester,
)

_TICKETS_PATH = "/api/v1/account/help/tickets"

AccountHelpTicketStatus = Literal["waiting_on_support", "waiting_on_requester", "resolved", "closed"]


class AccountHelpTicketLinkInput(TypedDict):
    """Something in Custd the ticket is about."""

    kind: str
    id: str
    url: str
    label: NotRequired[str]


class AccountHelpTicketLink(AccountHelpTicketLinkInput):
    linkUuid: NotRequired[str]
    createdAt: NotRequired[str]


class OpenAccountHelpTicketRequest(TypedDict):
    subject: str
    text: str
    links: NotRequired[list[AccountHelpTicketLinkInput]]


class ReplyAccountHelpTicketRequest(TypedDict):
    text: str


class MarkAccountHelpTicketReadRequest(TypedDict):
    lastReadSequence: int


class AccountHelpMessage(TypedDict):
    messageUuid: str
    ticketUuid: str
    sequence: int
    authorKind: str
    authorName: str
    sourceSlug: str
    text: str
    createdAt: str
    authorExternalId: NotRequired[str]


class AccountHelpTicketDetail(TypedDict):
    """One ticket with its public messages."""

    ticket: SupportPublicTicketSummary
    participants: list[SupportRequester]
    links: list[AccountHelpTicketLink]
    messages: list[AccountHelpMessage]


class AccountHelpClient:
    def __init__(self, admin: AdminClient) -> None:
        self._admin = admin

    def list_tickets(
        self,
        status: AccountHelpTicketStatus | None = None,
        *,
        limit: int | None = None,
        cursor: str | None = None,
    ) -> ListSupportTicketsResponse:
        """List the company's tickets, 50 a page unless ``limit`` (1 to 100) says otherwise."""
        query = {"status": status, "limit": limit, "cursor": cursor}
        return decode(ListSupportTicketsResponse, request(self._admin, "GET", _TICKETS_PATH, query=query))

    def open_ticket(
        self, body: OpenAccountHelpTicketRequest, options: AdminRequestOptions | None = None
    ) -> OpenSupportTicketResponse:
        """Open a ticket; an ``idempotency_key`` in ``options`` makes a repeat return the same one."""
        value = request(self._admin, "POST", _TICKETS_PATH, body=dict(body), options=options)
        return decode(OpenSupportTicketResponse, value)

    def get_ticket(self, ticket_uuid: str) -> AccountHelpTicketDetail:
        return decode(AccountHelpTicketDetail, request(self._admin, "GET", _ticket_path(ticket_uuid)))

    def reply_ticket(
        self, ticket_uuid: str, body: ReplyAccountHelpTicketRequest, options: AdminRequestOptions | None = None
    ) -> AccountHelpMessage:
        """Add a message; an ``idempotency_key`` in ``options`` makes a repeat return the same one."""
        path = _ticket_path(ticket_uuid) + "/messages"
        return decode(AccountHelpMessage, request(self._admin, "POST", path, body=dict(body), options=options))

    def resolve_ticket(self, ticket_uuid: str) -> SupportPublicTicketSummary:
        path = _ticket_path(ticket_uuid) + "/resolve"
        return decode(SupportPublicTicketSummary, request(self._admin, "POST", path))

    def mark_ticket_read(self, ticket_uuid: str, body: MarkAccountHelpTicketReadRequest) -> None:
        """Move the signed-in user's read marker to a message sequence."""
        request(self._admin, "PUT", _ticket_path(ticket_uuid) + "/read", body=dict(body))


def _ticket_path(ticket_uuid: str) -> str:
    return f"{_TICKETS_PATH}/{quote_path(ticket_uuid)}"

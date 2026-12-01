"""The signed-in tenant user's private message archive."""

from __future__ import annotations

import json
from typing import Literal, NotRequired, TypedDict, TypeVar, cast
from urllib.parse import urlencode

from .client import AdminTransport, CustdClient, TransportResult, _decode_dto, problem_request_error, quote_path

ROOT = "/api/v1/app/messages"
MAX_MEDIA_BYTES = 10 * 1024 * 1024
MAX_CONTEXT_LIMIT = 100
MAX_LOOKUP_LIMIT = 50

AppMessageSource = Literal["sms", "imessage", "whatsapp"]


class AppMessageSession(TypedDict):
    companySlug: str
    principalId: str
    importAllowed: bool
    whatsappSourceGeneration: NotRequired[int]


AppMessageConnectorState = Literal["active", "paused", "stale", "disconnected"]
AppMessageConnectorConnection = Literal["connecting", "importing_history", "syncing", "offline", "pair_again"]


class AppMessageConnectorControl(TypedDict):
    action: Literal["pause", "resume", "disconnect"]


class AppMessageConnectorReport(TypedDict):
    connectionState: AppMessageConnectorConnection
    pendingMedia: int


class AppMessageConnectorStatus(TypedDict):
    state: AppMessageConnectorState
    grantId: NotRequired[str]
    sourceGeneration: NotRequired[int]
    createdAt: NotRequired[str]
    updatedAt: NotRequired[str]
    lastReportAt: NotRequired[str]
    pendingMedia: NotRequired[int]
    connectionState: NotRequired[AppMessageConnectorConnection]


class AppMessageConnectorEnrollment(TypedDict):
    status: AppMessageConnectorStatus
    bearerToken: str


class AppMessageMutation(TypedDict):
    """One edit or revoke. A revoke may name the message's provider identity (providerMessageId
    and chatAddress, plus authorAddress in a group), so it suppresses a later sighting from any
    source even before Custd has seen the message."""

    externalId: str
    operationId: str
    kind: Literal["edit", "revoke"]
    revision: int
    text: NotRequired[str]
    providerMessageId: NotRequired[str]
    chatAddress: NotRequired[str]
    authorAddress: NotRequired[str]


class AppMessageMutationBatch(TypedDict):
    source: Literal["whatsapp"]
    mutations: list[AppMessageMutation]
    sourceGeneration: int


class AppMessageMutationResult(TypedDict):
    externalId: str
    operationId: str
    status: str
    errorCode: NotRequired[str]


class AppMessageMutationBatchResponse(TypedDict):
    results: list[AppMessageMutationResult]


class AppMessageInput(TypedDict):
    externalId: str
    threadId: str | None
    sender: str | None
    participants: list[str]
    timestamp: str
    direction: str
    text: str


class AppMessageBatchRequest(TypedDict):
    source: AppMessageSource
    messages: list[AppMessageInput]
    sourceGeneration: NotRequired[int]


class AppMessageImportResult(TypedDict):
    externalId: str
    status: str
    messageUuid: NotRequired[str]
    errorCode: NotRequired[str]


class AppMessageBatchResponse(TypedDict):
    results: list[AppMessageImportResult]


AppMessageAttachmentFilter = Literal["any", "image", "pdf", "photo", "screenshot", "document"]
"""Keeps messages with at least one current attachment of this kind."""

# query holds up to 512 characters: words, a quoted phrase or a whole number. Blank browses.
# personUuid keeps one person's messages; conversationUuid keeps one merged conversation's messages.
AppMessageSearchRequest = TypedDict(
    "AppMessageSearchRequest",
    {
        "query": str,
        "personUuid": str,
        "conversationUuid": str,
        "source": AppMessageSource,
        "from": str,
        "to": str,
        "limit": int,
        "cursor": str,
        "attachment": AppMessageAttachmentFilter,
    },
    total=False,
)


AppMessageThumbnailStatus = Literal["pending", "ready", "failed", "not_applicable"]


class AppMessageMediaThumbnail(TypedDict):
    """Thumbnail state of one attachment. When ready, download_thumbnail reads it."""

    status: AppMessageThumbnailStatus
    contentType: NotRequired[str]
    width: NotRequired[int]
    height: NotRequired[int]


class AppMessageMediaMetadata(TypedDict):
    mediaUuid: str
    contentType: str
    byteCount: int
    ocrStatus: str
    ocrText: NotRequired[str]
    imageKind: NotRequired[str]
    ocrDecision: NotRequired[str]
    textLikelihood: NotRequired[str]
    thumbnail: AppMessageMediaThumbnail


class AppMessageAttachmentPageMatch(TypedDict):
    """One attachment page that matched an archive search."""

    mediaUuid: str
    pageNumber: int


class AppMessageAuthor(TypedDict):
    """Who wrote a placed message. displayName is "You" for the owner, then the person's name."""

    actorUuid: str
    personUuid: NotRequired[str]
    displayName: str
    self: bool


class AppMessageConversation(TypedDict):
    """The merged chat a placed message belongs to, whichever address it was seen under."""

    conversationUuid: str
    displayName: str


class AppMessage(TypedDict):
    messageUuid: str
    source: str
    externalId: str
    threadId: str
    sender: str
    participants: list[str]
    timestamp: str
    direction: str
    text: str
    media: NotRequired[list[AppMessageMediaMetadata]]
    attachmentPageMatches: NotRequired[list[AppMessageAttachmentPageMatch]]
    author: NotRequired[AppMessageAuthor]
    """Absent until the archive places the message."""
    conversation: NotRequired[AppMessageConversation]


class AppMessageSearchResponse(TypedDict):
    messages: list[AppMessage]
    nextCursor: NotRequired[str]


class AppMessageReadResponse(TypedDict):
    message: AppMessage


class AppMessageContextRequest(TypedDict):
    """The conversation around one message.

    Without a cursor it returns the message and up to limit (1-100, default 20) messages on each
    side; before or after loads the next page on that side only, and they cannot be combined.
    """

    messageUuid: str
    limit: NotRequired[int]
    before: NotRequired[str]
    after: NotRequired[str]


class AppMessageContextResponse(TypedDict):
    anchorMessageUuid: str
    messages: list[AppMessage]
    """Messages oldest first."""
    beforeCursor: NotRequired[str]
    afterCursor: NotRequired[str]


class AppMessageDeleteSourceResponse(TypedDict):
    source: str
    deletedCount: int
    sourceGeneration: NotRequired[int]


class AppMessageMediaUpload(TypedDict):
    messageUuid: str
    image: bytes
    sourceGeneration: NotRequired[int]


class AppMessageMediaRef(TypedDict):
    messageUuid: str
    mediaUuid: str


AppMessageMediaType = Literal["image/jpeg", "image/png", "application/pdf"]
"""An original attachment is a JPEG, PNG or PDF; a thumbnail is a JPEG or PNG."""


class AppMessageMedia(TypedDict):
    contentType: AppMessageMediaType
    image: bytes
    """The attachment bytes, whatever their content type."""


class AppMessageSourceCoverage(TypedDict):
    """What one observation source saw: native, wacli, export or apple_reader."""

    source: str
    messages: int
    observations: int


class AppMessageCoverageSummary(TypedDict):
    chats: int
    chatsBehindBestSource: int
    messages: int
    unplacedMessages: int
    oldestMessageAt: NotRequired[str]
    newestMessageAt: NotRequired[str]
    openConflicts: int


class AppMessageAttachmentExtraction(TypedDict):
    pending: int
    ready: int
    partial: int
    failed: int
    skipped: int


class AppMessageThumbnailCoverage(TypedDict):
    notRequested: int
    pending: int
    ready: int
    failed: int


class AppMessageAttachmentCoverage(TypedDict):
    stored: int
    uploading: int
    extraction: AppMessageAttachmentExtraction
    thumbnails: AppMessageThumbnailCoverage


class AppMessageConflictCoverage(TypedDict):
    kind: str
    open: int


class AppMessageChatSources(TypedDict):
    primarySource: str
    bestSource: str
    behindBestSource: int
    observed: list[AppMessageSourceCoverage]


class AppMessageChatCoverage(TypedDict):
    chatUuid: str
    source: str
    kind: str
    name: NotRequired[str]
    messages: int
    oldestMessageAt: str
    newestMessageAt: str
    attachmentsStored: int
    openConflicts: int
    sources: AppMessageChatSources


class AppMessageCoverageReport(TypedDict):
    """What one owner's archive holds, what is missing and what is still recovering.

    status (complete, partial, stale or unavailable) and reasons are the headline; chats is the
    per-chat detail, behind their best source first.
    """

    status: str
    reasons: list[str]
    generatedAt: str
    summary: AppMessageCoverageSummary
    sources: list[AppMessageSourceCoverage]
    attachments: AppMessageAttachmentCoverage
    conflicts: list[AppMessageConflictCoverage]
    connector: AppMessageConnectorStatus
    chats: list[AppMessageChatCoverage]


class AppMessagePeopleRequest(TypedDict, total=False):
    """A query keeps people whose name contains it, ignoring case; limit is 1-50 (default 20)."""

    query: str
    limit: int


class AppMessagePerson(TypedDict):
    personUuid: str
    displayName: str


class AppMessagePeopleResponse(TypedDict):
    people: list[AppMessagePerson]


class AppMessageChatsRequest(TypedDict, total=False):
    """A query keeps conversations whose name contains it, ignoring case; limit is 1-50 (default 20)."""

    query: str
    limit: int


AppMessageChatKind = Literal["direct", "group"]


class AppMessageChat(TypedDict):
    conversationUuid: str
    displayName: str
    kind: AppMessageChatKind


class AppMessageChatsResponse(TypedDict):
    """Names starting with the query first, then the most recently active."""

    chats: list[AppMessageChat]


class AppMessageObservationInput(TypedDict):
    observationSource: Literal["native", "wacli", "export", "apple_reader"]
    recordKey: str
    previousRecordKey: NotRequired[str]
    chatAddress: str
    authorAddress: NotRequired[str]
    """Required for incoming messages."""
    direction: Literal["incoming", "outgoing"]
    providerMessageId: NotRequired[str]
    timestamp: str
    text: str


class AppMessageObservationBatch(TypedDict):
    """Sightings of messages from one source. The connector and native records name the generation."""

    source: AppMessageSource
    sourceGeneration: NotRequired[int]
    observations: list[AppMessageObservationInput]


class AppMessageObservationResult(TypedDict):
    recordKey: str
    outcome: str
    messageUuid: NotRequired[str]
    errorCode: NotRequired[str]


class AppMessageObservationBatchResponse(TypedDict):
    results: list[AppMessageObservationResult]


class AppMessageContactInput(TypedDict):
    address: str
    nameKind: Literal["address_book", "saved_contact", "business", "push"]
    name: str
    observedAt: str


class AppMessageChatNameInput(TypedDict):
    chatAddress: str
    name: str
    observedAt: str


class AppMessageContactBatch(TypedDict):
    """Names seen on one source for correspondents and group chats."""

    source: AppMessageSource
    sourceGeneration: NotRequired[int]
    contacts: list[AppMessageContactInput]
    chatNames: list[AppMessageChatNameInput]


class AppMessageContactBatchResponse(TypedDict):
    recordedNames: int
    linkedPeople: int


class AppMessageAddressBookCard(TypedDict):
    """One contact card; phones are international format: + and digits, for example +27821234567."""

    displayName: str
    phones: NotRequired[list[str]]
    emails: NotRequired[list[str]]


class AppMessageAddressBookRequest(TypedDict):
    """The owner's contact cards, up to 500. Each card becomes one person who owns its phones and emails."""

    cards: list[AppMessageAddressBookCard]


class AppMessageAddressBookResponse(TypedDict):
    """A card touching a person the owner confirmed is counted in conflicts and changes nothing."""

    created: int
    updated: int
    merged: int
    conflicts: int
    linkedSenders: int


class AppMessageAlias(TypedDict):
    address: str
    alias: str


class AppMessageAliasBatch(TypedDict):
    """Pairs of addresses on one source account that name the same correspondent or chat; up to 500."""

    source: AppMessageSource
    sourceGeneration: NotRequired[int]
    aliases: list[AppMessageAlias]


class AppMessageAliasResult(TypedDict):
    """One pair's result. An invalid pair changed nothing and did not block the others."""

    address: str
    alias: str
    status: Literal["linked", "invalid"]
    mergedMessages: int
    errorCode: NotRequired[str]


class AppMessageAliasBatchResponse(TypedDict):
    results: list[AppMessageAliasResult]


_DTO = TypeVar("_DTO")


class AppMessageClient:
    def __init__(self, client: CustdClient, transport: AdminTransport) -> None:
        self._client = client
        self._transport = transport

    def session(self) -> AppMessageSession:
        return self._request(AppMessageSession, "GET", "/session")

    def get_connector(self) -> AppMessageConnectorStatus:
        """Read the signed-in archive owner's connector status."""
        return self._request(AppMessageConnectorStatus, "GET", "/connector")

    def enroll_connector(self) -> AppMessageConnectorEnrollment:
        """Use a human tenant administrator token. The connector bearer is returned once."""
        return self._request(AppMessageConnectorEnrollment, "POST", "/connector/enroll")

    def control_connector(self, request: AppMessageConnectorControl) -> AppMessageConnectorStatus:
        return self._request(AppMessageConnectorStatus, "POST", "/connector/control", dict(request))

    def connector_session(self) -> AppMessageSession:
        """Verify a connector bearer and read its bound archive generation."""
        return self._request(AppMessageSession, "GET", "/connector/session")

    def report_connector(self, request: AppMessageConnectorReport) -> AppMessageConnectorStatus:
        """Use the connector bearer to report connection state and pending media."""
        return self._request(AppMessageConnectorStatus, "POST", "/connector/report", dict(request))

    def mutate(self, request: AppMessageMutationBatch) -> AppMessageMutationBatchResponse:
        """Apply native message edits or revocations with the connector bearer."""
        return self._request(AppMessageMutationBatchResponse, "POST", "/mutations", dict(request))

    def import_batch(self, request: AppMessageBatchRequest) -> AppMessageBatchResponse:
        return self._request(AppMessageBatchResponse, "POST", "/batch", dict(request))

    def search(self, request: AppMessageSearchRequest) -> AppMessageSearchResponse:
        return self._request(AppMessageSearchResponse, "POST", "/search", dict(request))

    def get(self, message_uuid: str) -> AppMessageReadResponse:
        return self._request(AppMessageReadResponse, "GET", f"/{quote_path(message_uuid)}")

    def context(self, request: AppMessageContextRequest) -> AppMessageContextResponse:
        """Read the conversation around one archived message, oldest first."""
        if request.get("before") and request.get("after"):
            raise ValueError("custd: archive context takes before or after, not both")
        limit = request.get("limit")
        if limit is not None and not 1 <= limit <= MAX_CONTEXT_LIMIT:
            raise ValueError(f"custd: archive context limit must be 1 to {MAX_CONTEXT_LIMIT}")
        query = {name: str(value) for name in ("limit", "before", "after") if (value := request.get(name))}
        path = f"/{quote_path(request['messageUuid'])}/context"
        if query:
            path += "?" + urlencode(query)
        return self._request(AppMessageContextResponse, "GET", path)

    def coverage(self) -> AppMessageCoverageReport:
        """Read the archive's coverage, with the owner's token or the owner's connector bearer."""
        return self._request(AppMessageCoverageReport, "GET", "/coverage")

    def people(self, request: AppMessagePeopleRequest | None = None) -> AppMessagePeopleResponse:
        """List the owner's people for the search person filter."""
        request = request or {}
        path = _lookup_path("people", request.get("query"), request.get("limit"))
        return self._request(AppMessagePeopleResponse, "GET", path)

    def chats(self, request: AppMessageChatsRequest | None = None) -> AppMessageChatsResponse:
        """List the owner's conversations for the search conversation filter."""
        request = request or {}
        path = _lookup_path("chats", request.get("query"), request.get("limit"))
        return self._request(AppMessageChatsResponse, "GET", path)

    def observe(self, batch: AppMessageObservationBatch) -> AppMessageObservationBatchResponse:
        """Record keyed sightings of messages from one source."""
        return self._request(AppMessageObservationBatchResponse, "POST", "/observations", dict(batch))

    def record_contacts(self, batch: AppMessageContactBatch) -> AppMessageContactBatchResponse:
        """Record correspondent and group names seen on one source."""
        return self._request(AppMessageContactBatchResponse, "POST", "/contacts", dict(batch))

    def import_address_book(self, request: AppMessageAddressBookRequest) -> AppMessageAddressBookResponse:
        """Import the owner's contact cards as people across every source."""
        return self._request(AppMessageAddressBookResponse, "POST", "/people/address-book", dict(request))

    def link_aliases(self, batch: AppMessageAliasBatch) -> AppMessageAliasBatchResponse:
        """Record that each pair of addresses on one source names the same correspondent or chat."""
        return self._request(AppMessageAliasBatchResponse, "POST", "/aliases", dict(batch))

    def delete_source(self, source: AppMessageSource) -> AppMessageDeleteSourceResponse:
        return self._request(AppMessageDeleteSourceResponse, "DELETE", f"/sources/{quote_path(source)}")

    def upload_media(self, upload: AppMessageMediaUpload) -> AppMessageMediaMetadata:
        image = upload["image"]
        if not 0 < len(image) <= MAX_MEDIA_BYTES:
            raise ValueError("custd: archive image must contain 1 byte to 10 MiB")
        path = f"/{quote_path(upload['messageUuid'])}/media"
        generation = upload.get("sourceGeneration")
        if generation is not None and not 0 < generation < (1 << 63):
            raise ValueError("custd: archive source generation must be a positive int64")
        return self._request(AppMessageMediaMetadata, "PUT", path, image, generation=generation)

    def download_media(self, ref: AppMessageMediaRef) -> AppMessageMedia:
        """Read one original attachment: a JPEG, PNG or PDF, typed by the server's Content-Type."""
        return self._download(_media_path(ref), "archive attachment", _ORIGINAL_TYPES)

    def download_thumbnail(self, ref: AppMessageMediaRef) -> AppMessageMedia:
        """Read the verified thumbnail of one archive image; Custd answers not found until it exists."""
        return self._download(f"{_media_path(ref)}/thumbnail", "archive thumbnail", _THUMBNAIL_TYPES)

    def _download(self, path: str, noun: str, allowed: dict[str, str]) -> AppMessageMedia:
        result = self._send("GET", path)
        image = result.get("body")
        headers = result.get("headers") or {}
        content_type = next((value for key, value in headers.items() if key.lower() == "content-type"), "")
        if (
            not isinstance(image, bytes)
            or not 0 < len(image) <= MAX_MEDIA_BYTES
            or content_type not in allowed
        ):
            raise ValueError(f"custd: {noun} must be {_allowed_names(allowed)} and contain 1 byte to 10 MiB")
        return {"contentType": cast(AppMessageMediaType, content_type), "image": image}

    def _request(
        self,
        dto: type[_DTO],
        method: str,
        path: str,
        payload: dict[str, object] | bytes | None = None,
        *,
        generation: int | None = None,
    ) -> _DTO:
        body = self._send(method, path, payload, generation=generation).get("body")
        return _decode_dto(dto, json.loads(body) if isinstance(body, str) else body)

    def _send(
        self, method: str, path: str, payload: dict[str, object] | bytes | None = None, *, generation: int | None = None
    ) -> TransportResult:
        headers = self._client._headers()
        if isinstance(payload, bytes):
            headers["Content-Type"] = "application/octet-stream"
        if generation is not None:
            headers["X-Custd-Source-Generation"] = str(generation)
        result = self._transport(method, self._client.base_url + ROOT + path, payload, headers, self._client.timeout)
        status = result["status"]
        if not 200 <= status < 300:
            raise problem_request_error(status, result.get("body"), "message archive")
        return result


_THUMBNAIL_TYPES = {"image/jpeg": "JPEG", "image/png": "PNG"}
_ORIGINAL_TYPES = {**_THUMBNAIL_TYPES, "application/pdf": "PDF"}


def _allowed_names(allowed: dict[str, str]) -> str:
    names = list(allowed.values())
    return ", ".join(names[:-1]) + " or " + names[-1]


def _media_path(ref: AppMessageMediaRef) -> str:
    return f"/{quote_path(ref['messageUuid'])}/media/{quote_path(ref['mediaUuid'])}"


def _lookup_path(lookup: str, query: str | None, limit: int | None) -> str:
    """Builds a name lookup path; an omitted limit takes the server default."""
    if limit is not None and not 1 <= limit <= MAX_LOOKUP_LIMIT:
        raise ValueError(f"custd: archive {lookup} limit must be 1 to {MAX_LOOKUP_LIMIT}")
    params = {name: str(value) for name, value in (("query", query), ("limit", limit)) if value}
    return f"/{lookup}" + ("?" + urlencode(params) if params else "")

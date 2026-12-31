"""The signed-in end user's own profile in a hosted application, under ``/api/v1/app/profile``.

Every call carries the user's application access token (with the application's profile scope) as
``Authorization: Bearer``; no Site key is involved. A photo is PNG or WebP of at most 256 KiB.
"""

from __future__ import annotations

import json
import re
from collections.abc import Callable, Mapping
from dataclasses import dataclass, field
from typing import Any, Literal, NotRequired, TypedDict
from urllib.parse import quote, urlsplit

from ._wire import AdminRequestOptions, answer, decode, send
from .admin_auth_project_calls import (
    AddContactEmailRequest,
    AddContactPhoneRequest,
    ContactEmailPoint,
    ContactPhonePoint,
)
from .app_profile_calls import CurrentAppProfile, CurrentAppProfileCalls
from .errors import RequestError
from .transport import AdminTransport, TransportResult, default_admin_transport, header, no_redirect_transport
from .version import IDENTITY

__all__ = [
    "AppAccountEntry",
    "AppAccountEntryRequest",
    "CONTACT_POINT_KIND_EMAIL",
    "CONTACT_POINT_KIND_PHONE",
    "CURRENT_APP_PROFILE_PHOTO_TYPES",
    "ConfirmContactVerificationRequest",
    "ContactPointKind",
    "ContactPointList",
    "ContactVerificationChallengeResponse",
    "CurrentAppProfileClient",
    "CurrentAppProfilePhoto",
    "MAX_CURRENT_APP_PROFILE_PHOTO_BYTES",
]

CURRENT_APP_PROFILE_PHOTO_PATH = "/api/v1/app/profile/photo"
CURRENT_APP_PROFILE_CONTACTS_PATH = "/api/v1/app/profile/contacts"
CURRENT_APP_PROFILE_CONTACT_EMAILS_PATH = f"{CURRENT_APP_PROFILE_CONTACTS_PATH}/emails"
CURRENT_APP_PROFILE_CONTACT_PHONES_PATH = f"{CURRENT_APP_PROFILE_CONTACTS_PATH}/phones"
CURRENT_APP_PROFILE_PHOTO_TYPES = ("image/png", "image/webp")
MAX_CURRENT_APP_PROFILE_PHOTO_BYTES = 256 * 1024
CONTACT_POINT_KIND_EMAIL: Literal["email"] = "email"
CONTACT_POINT_KIND_PHONE: Literal["phone"] = "phone"
ContactPointKind = Literal["email", "phone"]
APP_SETTINGS_ENTRY_PATH = "/settings/entry"
MAX_APP_ACCOUNT_RETURN_PATH_BYTES = 512
# 32 bytes as strict unpadded base64url: the last character carries only two data bits.
_APP_ACCOUNT_ENTRY_TICKET = re.compile(r"[A-Za-z0-9_-]{42}[AEIMQUYcgkosw048]")
# A lowercase DNS name or a bracketed IPv6 literal; the URL parser alone admits other host bytes.
_ORIGIN_HOST = re.compile(r"[a-z0-9.-]+|\[[0-9a-f:.]+\]")
_INVALID_APP_ACCOUNT_ENTRY_RESPONSE = "custd: invalid app account entry response"


class CurrentAppProfilePhoto(TypedDict):
    contentType: str
    data: bytes


class ContactPointList(TypedDict):
    """Email and phone contact points linked to the signed-in application user."""

    emails: list[ContactEmailPoint]
    phones: list[ContactPhonePoint]
    defaultPhoneRegion: NotRequired[str]


class ConfirmContactVerificationRequest(TypedDict):
    """One-time verification code submission for a linked email or phone contact point."""

    code: str


class ContactVerificationChallengeResponse(TypedDict):
    """Active verification challenge returned when contact verification starts."""

    contactKind: ContactPointKind
    linkId: str
    destination: str
    expiresAt: str
    lastSentAt: str


@dataclass(frozen=True, slots=True)
class AppAccountEntryRequest:
    """Binds a hosted settings ticket to a registered application origin.

    Take ``issuer`` and ``application_origin`` from trusted deployment configuration.
    ``return_path`` is the page on the application origin that hosted settings links back to,
    such as ``"/mine"``; empty links to the application's home.
    """

    issuer: str
    application_origin: str
    return_path: str = ""


@dataclass(frozen=True, slots=True)
class AppAccountEntry:
    """For a same-tab form POST to ``action_url``.

    The ticket is a short-lived, one-use credential: keep it out of URLs and logs.
    """

    action_url: str
    ticket: str = field(repr=False)


class CurrentAppProfileClient(CurrentAppProfileCalls):
    """The signed-in user's own profile, their photo and the way into the hosted settings."""

    def __init__(
        self,
        api_base_url: str,
        access_token: str | Callable[[], str],
        *,
        timeout: float = 10.0,
        transport: AdminTransport | None = None,
    ) -> None:
        super().__init__(self)
        self.api_base_url = api_base_url.rstrip("/")
        self._access_token = access_token
        self.timeout = timeout
        self._transport = transport or default_admin_transport
        # The issuer must not forward the bearer to another host through a redirect.
        self._entry_transport = transport or no_redirect_transport

    def exchange(
        self,
        method: str,
        path: str,
        body: dict[str, Any] | bytes | None = None,
        headers: Mapping[str, str] | None = None,
        options: AdminRequestOptions | None = None,
    ) -> TransportResult:
        """Send one call with the user's application access token."""
        sent = {"Content-Type": "application/json"} if isinstance(body, dict) else {}
        sent.update({**(headers or {}), "Authorization": f"Bearer {self._token()}"})
        return self._transport(method, self.api_base_url + path, body, sent, self.timeout)

    def read_photo(self) -> CurrentAppProfilePhoto:
        """Read the signed-in user's photo."""
        result = self.exchange("GET", CURRENT_APP_PROFILE_PHOTO_PATH)
        body = result.get("body")
        if int(result["status"]) >= 400:
            answer(int(result["status"]), body, CURRENT_APP_PROFILE_PHOTO_PATH)
        if not isinstance(body, bytes):
            raise ValueError("custd: app profile photo response must be bytes")
        return CurrentAppProfilePhoto(
            contentType=header(result.get("headers"), "content-type").split(";")[0], data=body
        )

    def upload_photo(self, data: bytes, content_type: str) -> CurrentAppProfile:
        return self._photo("PUT", data, content_type)

    def initialize_photo(self, data: bytes, content_type: str) -> CurrentAppProfile:
        """Fill a previously uninitialized photo and return the current profile."""
        return self._photo("POST", data, content_type)

    def list_contacts(self) -> ContactPointList:
        """List every email and phone contact point linked to the signed-in user."""
        return decode(ContactPointList, send(self._api, "GET", CURRENT_APP_PROFILE_CONTACTS_PATH))

    def add_email(self, request: AddContactEmailRequest) -> ContactEmailPoint:
        """Link an additional email address to the signed-in user."""
        return decode(ContactEmailPoint, send(self._api, "POST", CURRENT_APP_PROFILE_CONTACT_EMAILS_PATH, body=request))

    def remove_email(self, link_id: str) -> ContactPointList:
        """Remove a linked email address from the signed-in user."""
        return decode(
            ContactPointList,
            send(self._api, "DELETE", f"{CURRENT_APP_PROFILE_CONTACT_EMAILS_PATH}/{_contact_link_id(link_id)}"),
        )

    def promote_email(self, link_id: str) -> ContactEmailPoint:
        """Promote a linked email address to primary."""
        return decode(
            ContactEmailPoint,
            send(self._api, "POST", f"{CURRENT_APP_PROFILE_CONTACT_EMAILS_PATH}/{_contact_link_id(link_id)}/primary"),
        )

    def start_email_verification(self, link_id: str) -> ContactVerificationChallengeResponse:
        """Start a verification challenge for a linked email address."""
        return decode(
            ContactVerificationChallengeResponse,
            send(self._api, "POST", f"{CURRENT_APP_PROFILE_CONTACT_EMAILS_PATH}/{_contact_link_id(link_id)}/verify"),
        )

    def confirm_email_verification(
        self, link_id: str, request: ConfirmContactVerificationRequest
    ) -> ContactEmailPoint:
        """Confirm a linked email address verification challenge with its one-time code."""
        return decode(
            ContactEmailPoint,
            send(
                self._api,
                "POST",
                f"{CURRENT_APP_PROFILE_CONTACT_EMAILS_PATH}/{_contact_link_id(link_id)}/verify/confirm",
                body=request,
            ),
        )

    def add_phone(self, request: AddContactPhoneRequest) -> ContactPhonePoint:
        """Link an additional phone number to the signed-in user."""
        return decode(ContactPhonePoint, send(self._api, "POST", CURRENT_APP_PROFILE_CONTACT_PHONES_PATH, body=request))

    def remove_phone(self, link_id: str) -> ContactPointList:
        """Remove a linked phone number from the signed-in user."""
        return decode(
            ContactPointList,
            send(self._api, "DELETE", f"{CURRENT_APP_PROFILE_CONTACT_PHONES_PATH}/{_contact_link_id(link_id)}"),
        )

    def promote_phone(self, link_id: str) -> ContactPhonePoint:
        """Promote a linked phone number to primary."""
        return decode(
            ContactPhonePoint,
            send(self._api, "POST", f"{CURRENT_APP_PROFILE_CONTACT_PHONES_PATH}/{_contact_link_id(link_id)}/primary"),
        )

    def start_phone_verification(self, link_id: str) -> ContactVerificationChallengeResponse:
        """Start a verification challenge for a linked phone number."""
        return decode(
            ContactVerificationChallengeResponse,
            send(self._api, "POST", f"{CURRENT_APP_PROFILE_CONTACT_PHONES_PATH}/{_contact_link_id(link_id)}/verify"),
        )

    def confirm_phone_verification(
        self, link_id: str, request: ConfirmContactVerificationRequest
    ) -> ContactPhonePoint:
        """Confirm a linked phone number verification challenge with its one-time code."""
        return decode(
            ContactPhonePoint,
            send(
                self._api,
                "POST",
                f"{CURRENT_APP_PROFILE_CONTACT_PHONES_PATH}/{_contact_link_id(link_id)}/verify/confirm",
                body=request,
            ),
        )

    def create_account_entry(self, request: AppAccountEntryRequest) -> AppAccountEntry:
        """Obtain a hosted settings ticket for the signed-in user's application session."""
        token = self._token()
        issuer = _account_entry_origin(request.issuer.removesuffix("/"))
        body: dict[str, Any] = {"applicationOrigin": _account_entry_origin(request.application_origin)}
        if request.return_path:
            if not _valid_account_return_path(request.return_path):
                raise ValueError("custd: app account return path must be a path on the application origin")
            body["returnPath"] = request.return_path
        action = issuer + APP_SETTINGS_ENTRY_PATH
        headers = {"Authorization": f"Bearer {token}", "Content-Type": "application/json", "X-Custd-Sdk": IDENTITY}
        result = self._entry_transport("POST", action + "/ticket", body, headers, self.timeout)
        status = int(result["status"])
        # Status only: an issuer error body could carry ticket material.
        if not 200 <= status < 300:
            raise RequestError(f"custd: app account entry request failed with status {status}", status=status)
        try:
            decoded = json.loads(result.get("body") or "")
        except (TypeError, ValueError):
            raise ValueError(_INVALID_APP_ACCOUNT_ENTRY_RESPONSE) from None
        if not isinstance(decoded, dict) or decoded.get("actionUrl") != action:
            raise ValueError(_INVALID_APP_ACCOUNT_ENTRY_RESPONSE)
        ticket = decoded.get("ticket")
        if not isinstance(ticket, str) or not _APP_ACCOUNT_ENTRY_TICKET.fullmatch(ticket):
            raise ValueError(_INVALID_APP_ACCOUNT_ENTRY_RESPONSE)
        return AppAccountEntry(action_url=action, ticket=ticket)

    def _photo(self, method: str, data: bytes, content_type: str) -> CurrentAppProfile:
        if content_type not in CURRENT_APP_PROFILE_PHOTO_TYPES or not data:
            raise ValueError("custd: app profile photo must be non-empty PNG or WebP")
        if len(data) > MAX_CURRENT_APP_PROFILE_PHOTO_BYTES:
            raise ValueError("custd: app profile photo must be at most 256 KiB")
        result = self.exchange(method, CURRENT_APP_PROFILE_PHOTO_PATH, data, {"Content-Type": content_type})
        body = answer(int(result["status"]), result.get("body"), CURRENT_APP_PROFILE_PHOTO_PATH)
        return decode(CurrentAppProfile, body)

    def _token(self) -> str:
        token = self._access_token() if callable(self._access_token) else self._access_token
        if not token or any(character.isspace() for character in token):
            raise ValueError("custd: application access token is required")
        return token


def _account_entry_origin(raw: str) -> str:
    """Return ``raw`` when it is already a serialized HTTPS origin: no path, credentials or ``:443``."""
    try:
        parts = urlsplit(raw)
        port = parts.port
    except ValueError:
        parts, port = None, None
    if (
        parts is None
        or parts.scheme != "https"
        or not _ORIGIN_HOST.fullmatch(parts.netloc.rsplit(":", 1)[0] if port is not None else parts.netloc)
        or port == 443
        or "https://" + parts.netloc != raw
    ):
        raise ValueError("custd: app account entry requires a serialized HTTPS origin")
    return raw


def _contact_link_id(link_id: str) -> str:
    trimmed = link_id.strip()
    if not trimmed:
        raise ValueError("custd: contact link_id is required")
    return quote(trimmed, safe="")


def _valid_account_return_path(path: str) -> bool:
    """Mirror the issuer: an absolute path with an optional query and no fragment."""
    return (
        len(path.encode("utf-8")) <= MAX_APP_ACCOUNT_RETURN_PATH_BYTES
        and path.startswith("/")
        and not path.startswith("//")
        and not any(character in "\\#" or character <= " " or character == "\x7f" for character in path)
    )

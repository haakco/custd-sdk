"""The data-space owner's AI settings session that a broker's handoff code opens.

A broker issues the code with ``client.admin.site_domains.create_ai_owner_handoff``. Redeeming it at
the handoff's ``redeemUrl`` from the broker's hub origin opens a ten-minute owner session, held in an
HttpOnly cookie. The session names its own tenant, so these calls carry no bearer token, no
companySlug and no support-context header. A change presents the ``sessionBinding`` the settings
read returned and the Custd origin, as the Custd-hosted page does.
"""

from __future__ import annotations

import http.cookies
import urllib.parse
from collections.abc import Mapping
from typing import Any, TypedDict

from ._wire import PUBLIC_TIMEOUT_SECONDS, AdminRequestOptions, PublicCaller, answer
from .admin_site_domain_calls import SiteAIOwnerHandoff
from .site_ai_owner_calls import SiteAIOwnerCalls
from .transport import AdminTransport, TransportResult, assert_secure_or_local_http, header, no_redirect_transport
from .version import IDENTITY

__all__ = [
    "SITE_AI_OWNER_BINDING_HEADER",
    "SITE_AI_OWNER_COOKIE",
    "SiteAIOwnerClient",
    "SiteAIOwnerSession",
    "redeem_site_ai_owner_handoff",
]

SITE_AI_OWNER_COOKIE = "__Host-custd-site-ai-owner"
SITE_AI_OWNER_BINDING_HEADER = "X-Custd-Site-AI-Session"
_REDEEM_PATH = "/api/v1/site-ai-owner/redeem"
_SEE_OTHER = 303


class SiteAIOwnerSession(TypedDict):
    """An open owner session: the Custd origin it lives on and its session cookie value."""

    origin: str
    cookie: str


def redeem_site_ai_owner_handoff(
    handoff: SiteAIOwnerHandoff,
    hub_origin: str,
    *,
    timeout: float = PUBLIC_TIMEOUT_SECONDS,
    transport: AdminTransport | None = None,
) -> SiteAIOwnerSession:
    """Redeem a handoff code from the broker's hub origin and return the session it opens."""
    redeem_url = handoff["redeemUrl"]
    assert_secure_or_local_http(redeem_url, "redeemUrl")
    parsed = urllib.parse.urlsplit(redeem_url)
    if parsed.path != _REDEEM_PATH or parsed.query or parsed.fragment:
        raise ValueError("custd: redeemUrl must be the Custd site-ai-owner redeem address")
    headers = {
        "Content-Type": "application/x-www-form-urlencoded",
        "Origin": hub_origin,
        "X-Custd-Sdk": IDENTITY,
    }
    form = urllib.parse.urlencode({"code": handoff["code"]}).encode("utf-8")
    result = (transport or no_redirect_transport)("POST", redeem_url, form, headers, timeout)
    status = int(result["status"])
    if status != _SEE_OTHER:
        answer(status, result.get("body"), _REDEEM_PATH)
        raise ValueError(f"custd: AI settings redemption answered HTTP {status}, not a session")
    cookies = http.cookies.SimpleCookie(header(result.get("headers"), "Set-Cookie"))
    if SITE_AI_OWNER_COOKIE not in cookies or not cookies[SITE_AI_OWNER_COOKIE].value:
        raise ValueError("custd: AI settings redemption did not open a session")
    return SiteAIOwnerSession(origin=f"{parsed.scheme}://{parsed.netloc}", cookie=cookies[SITE_AI_OWNER_COOKIE].value)


class SiteAIOwnerClient(SiteAIOwnerCalls):
    """The settings calls of one open owner session."""

    def __init__(
        self,
        session: SiteAIOwnerSession,
        *,
        timeout: float = PUBLIC_TIMEOUT_SECONDS,
        transport: AdminTransport | None = None,
    ) -> None:
        super().__init__(self)
        self._session = session
        self._timeout = timeout
        self._transport = transport or no_redirect_transport

    def exchange(
        self,
        method: str,
        path: str,
        body: dict[str, Any] | bytes | None = None,
        headers: Mapping[str, str] | None = None,
        options: AdminRequestOptions | None = None,
    ) -> TransportResult:
        """Send one call with the session cookie; a change also names the Custd origin."""
        sent = {"Cookie": f"{SITE_AI_OWNER_COOKIE}={self._session['cookie']}", **(headers or {})}
        if headers:
            sent["Origin"] = self._session["origin"]
        return PublicCaller(self._session["origin"], self._timeout, self._transport).exchange(method, path, body, sent)

"""Impersonation sessions: an operator acting as one of a tenant's users.

Each is audited and ends on its own at ``expiresAt``; stop and terminate end it early.
Enum-like strings are open sets.
"""

from __future__ import annotations

import urllib.parse
from typing import TYPE_CHECKING, NotRequired, TypedDict, cast

if TYPE_CHECKING:
    from .client import AdminClient, AdminRequestOptions

IMPERSONATION_SESSIONS_PATH = "/impersonation-sessions"


class ImpersonationSessionCreateRequest(TypedDict):
    companySlug: str
    targetUserUuid: str
    reason: str
    expiresAt: str


class ImpersonationSession(TypedDict):
    sessionUuid: str
    companySlug: str
    targetUserUuid: str
    targetUserEmail: NotRequired[str]
    reason: str
    consentState: str
    startedAt: str
    expiresAt: str
    stoppedAt: str | None
    stopReason: NotRequired[str]


class ImpersonationSessionListResponse(TypedDict):
    sessions: list[ImpersonationSession]


class ImpersonationSessionEnd(TypedDict):
    """The state a stop or terminate left the session in: ``stopped`` or ``terminated``."""

    sessionUuid: str
    state: str


class ImpersonationAdminClient:
    def __init__(self, admin: AdminClient) -> None:
        self._admin = admin

    def start(
        self, request: ImpersonationSessionCreateRequest, options: AdminRequestOptions | None = None
    ) -> ImpersonationSession:
        response = self._admin.request("POST", IMPERSONATION_SESSIONS_PATH, dict(request), options)
        return cast(ImpersonationSession, response)

    def list(self, options: AdminRequestOptions | None = None) -> ImpersonationSessionListResponse:
        response = self._admin.request("GET", IMPERSONATION_SESSIONS_PATH, None, options)
        return ImpersonationSessionListResponse(
            sessions=cast(list[ImpersonationSession], response.get("sessions") or [])
        )

    def stop(self, session_uuid: str, options: AdminRequestOptions | None = None) -> ImpersonationSessionEnd:
        """End the operator's own session."""
        return self._action(session_uuid, "/stop", options)

    def terminate(self, session_uuid: str, options: AdminRequestOptions | None = None) -> ImpersonationSessionEnd:
        """End another operator's session."""
        return self._action(session_uuid, "/terminate", options)

    def _action(self, session_uuid: str, action: str, options: AdminRequestOptions | None) -> ImpersonationSessionEnd:
        path = f"{IMPERSONATION_SESSIONS_PATH}/{urllib.parse.quote(session_uuid, safe='')}{action}"
        return cast(ImpersonationSessionEnd, self._admin.request("POST", path, None, options))

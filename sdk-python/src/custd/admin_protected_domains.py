"""Protected domain names.

A name in the site ranking, or one staff added, cannot be used by a company until staff allow an
exception. ``client.admin.protected_domains`` manages the names and exceptions and needs
``platform.protected_domains.manage``. ``client.admin.protected_domain_sync`` keeps another
product's copy of the names in step with Custd; its machine credential needs
``protected_domains.read`` to export and ``protected_domains.write`` to change.
"""

from __future__ import annotations

from collections.abc import Mapping
from typing import Literal, TypedDict

from ._wire import answer, decode, exchange, request
from .app_discovery import APP_READ_MODIFIED, APP_READ_NOT_MODIFIED, AppConditionalRead
from .client import AdminClient, quote_path

ProtectedDomainSource = Literal["ranking", "operator"]
ProtectedDomainSurface = Literal["site", "sign_in", "reply_email", "app"]

# The name is in the imported site ranking.
PROTECTED_DOMAIN_SOURCE_RANKING: ProtectedDomainSource = "ranking"
# Staff added the name.
PROTECTED_DOMAIN_SOURCE_OPERATOR: ProtectedDomainSource = "operator"

# 404: staff do not protect the name, so a removal is already done.
PROTECTED_DOMAIN_NOT_FOUND_CODE = "protected_domain_not_found"
# 409: only the ranking protects the name, so staff cannot remove it.
PROTECTED_DOMAIN_RANKING_CODE = "protected_domain_ranking"
# 422: the name cannot be protected.
PROTECTED_DOMAIN_NAME_INVALID_CODE = "protected_domain_name_invalid"
# 404: the exception does not exist or was withdrawn.
PROTECTED_DOMAIN_EXCEPTION_NOT_FOUND_CODE = "protected_domain_exception_not_found"
# 422 on a customer surface: the domain is protected.
DOMAIN_PROTECTED_CODE = "domain_protected"
# 503 on a customer surface: the domain could not be checked.
DOMAIN_CHECK_UNAVAILABLE_CODE = "domain_check_unavailable"

_ADMIN_DOMAINS_PATH = "/api/v1/admin/protected-domains"
_ADMIN_EXCEPTIONS_PATH = "/api/v1/admin/protected-domain-exceptions"
_SYNC_PATH = "/api/v1/protected-domains"


class ProtectedDomain(TypedDict):
    """One protected name; ``reason`` is empty for a ranking name."""

    protectedDomainUuid: str
    name: str
    source: ProtectedDomainSource
    reason: str
    createdAt: str


class ProtectedDomainList(TypedDict):
    """One page, sorted by name; ``total`` counts every match."""

    protectedDomains: list[ProtectedDomain]
    total: int


class ProtectedDomainAddRequest(TypedDict):
    name: str
    reason: str


class ProtectedDomainException(TypedDict):
    """A company allowed to use a protected name. This is a record, not a raisable error."""

    exceptionUuid: str
    companySlug: str
    companyName: str
    name: str
    reason: str
    createdAt: str


class ProtectedDomainExceptionList(TypedDict):
    exceptions: list[ProtectedDomainException]
    total: int


class ProtectedDomainExceptionRequest(TypedDict):
    companySlug: str
    name: str
    reason: str


class ProtectedDomainHeldName(TypedDict):
    """A company name in use that the protected name ``protectedBy`` covers."""

    companySlug: str
    companyName: str
    surface: ProtectedDomainSurface
    name: str
    protectedBy: str


class ProtectedDomainHeldNameList(TypedDict):
    heldNames: list[ProtectedDomainHeldName]


class ProtectedDomainExportName(TypedDict):
    """A name held by both sources appears once per source."""

    name: str
    source: ProtectedDomainSource


class ProtectedDomainExport(TypedDict):
    """The whole protected list. Treat an export with no names as a failed pull."""

    names: list[ProtectedDomainExportName]


class ProtectedDomainSyncAddRequest(TypedDict):
    """``staffReference`` is the product's own opaque staff identifier, never an email address."""

    name: str
    reason: str
    staffReference: str


class ProtectedDomainSyncRemoveRequest(TypedDict):
    """``staffReference`` is the product's own opaque staff identifier, never an email address."""

    reason: str
    staffReference: str


class ProtectedDomainAdminClient:
    def __init__(self, admin: AdminClient) -> None:
        self._admin = admin

    def list(
        self,
        *,
        search: str | None = None,
        source: ProtectedDomainSource | None = None,
        limit: int | None = None,
        offset: int | None = None,
    ) -> ProtectedDomainList:
        """One page of protected names; ``search`` matches part of a name."""
        query = {"search": search, "source": source, "limit": limit, "offset": offset}
        return decode(ProtectedDomainList, request(self._admin, "GET", _ADMIN_DOMAINS_PATH, query=query))

    def add(self, body: ProtectedDomainAddRequest) -> ProtectedDomain:
        """Protect a name. Repeating it returns the existing name."""
        return decode(ProtectedDomain, request(self._admin, "POST", _ADMIN_DOMAINS_PATH, body=dict(body)))

    def remove(self, protected_domain_uuid: str, reason: str) -> None:
        """Stop protecting a name staff added; a ranking name is refused."""
        path = f"{_ADMIN_DOMAINS_PATH}/{quote_path(protected_domain_uuid)}"
        request(self._admin, "DELETE", path, body={"reason": reason})

    def list_held_names(self) -> ProtectedDomainHeldNameList:
        """The names companies already use that a protected name covers."""
        return decode(ProtectedDomainHeldNameList, request(self._admin, "GET", f"{_ADMIN_DOMAINS_PATH}/held"))

    def list_exceptions(
        self, *, search: str | None = None, limit: int | None = None, offset: int | None = None
    ) -> ProtectedDomainExceptionList:
        """One page of exceptions; ``search`` matches part of the name, company slug or company name."""
        query = {"search": search, "limit": limit, "offset": offset}
        return decode(ProtectedDomainExceptionList, request(self._admin, "GET", _ADMIN_EXCEPTIONS_PATH, query=query))

    def allow_exception(self, body: ProtectedDomainExceptionRequest) -> ProtectedDomainException:
        """Let a company use a protected name. Repeating it returns the existing exception."""
        return decode(ProtectedDomainException, request(self._admin, "POST", _ADMIN_EXCEPTIONS_PATH, body=dict(body)))

    def withdraw_exception(self, exception_uuid: str, reason: str) -> None:
        path = f"{_ADMIN_EXCEPTIONS_PATH}/{quote_path(exception_uuid)}"
        request(self._admin, "DELETE", path, body={"reason": reason})


class ProtectedDomainSyncClient:
    def __init__(self, admin: AdminClient) -> None:
        self._admin = admin

    def export(self, etag: str | None = None) -> AppConditionalRead[ProtectedDomainExport]:
        """The whole protected list; with the last export's ``etag`` an unchanged list is ``not_modified``."""
        path = f"{_SYNC_PATH}/export"
        result = exchange(self._admin, "GET", path, headers={"If-None-Match": etag} if etag else None)
        status = int(result["status"])
        if status == 304 and etag:
            return {"status": APP_READ_NOT_MODIFIED, "etag": etag}
        read: AppConditionalRead[ProtectedDomainExport] = {
            "status": APP_READ_MODIFIED,
            "data": decode(ProtectedDomainExport, answer(status, result.get("body"), path)),
        }
        answered = _etag(result.get("headers"))
        if answered:
            read["etag"] = answered
        return read

    def add(self, body: ProtectedDomainSyncAddRequest) -> ProtectedDomain:
        """Protect a name. Repeating it returns the existing name."""
        return decode(ProtectedDomain, request(self._admin, "POST", _SYNC_PATH, body=dict(body)))

    def remove(self, name: str, body: ProtectedDomainSyncRemoveRequest) -> None:
        """Stop protecting a name staff added.

        ``PROTECTED_DOMAIN_NOT_FOUND_CODE`` means it is already removed and
        ``PROTECTED_DOMAIN_RANKING_CODE`` that only the ranking protects it.
        """
        request(self._admin, "DELETE", f"{_SYNC_PATH}/{quote_path(name)}", body=dict(body))


def _etag(headers: object) -> str | None:
    if not isinstance(headers, Mapping):
        return None
    return next((str(value) for name, value in headers.items() if str(name).lower() == "etag"), None)

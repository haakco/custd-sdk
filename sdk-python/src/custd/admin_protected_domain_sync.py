"""The conditional export of the protected domains; the other calls are generated."""

from __future__ import annotations

from typing import Generic, NotRequired, TypedDict, TypeVar

from ._wire import answer, decode
from .admin_protected_domain_sync_calls import ProtectedDomainExport, ProtectedDomainSyncCalls
from .transport import header

__all__ = [
    "APP_READ_MODIFIED",
    "APP_READ_NOT_MODIFIED",
    "AppConditionalRead",
    "ProtectedDomainSyncClient",
]

APP_READ_MODIFIED = "modified"
APP_READ_NOT_MODIFIED = "not_modified"
T = TypeVar("T")


class AppConditionalRead(TypedDict, Generic[T]):
    """A read that may be answered from the caller's copy: ``data`` is present only when modified."""

    status: str
    etag: NotRequired[str]
    data: NotRequired[T]


class ProtectedDomainSyncClient(ProtectedDomainSyncCalls):
    """Keeps a product's own list of protected domains in step with Custd."""

    def export(self, etag: str | None = None) -> AppConditionalRead[ProtectedDomainExport]:
        """The whole protected list; with the last export's ``etag`` an unchanged list is ``not_modified``."""
        path = "/api/v1/protected-domains/export"
        result = self._api.exchange("GET", path, headers={"If-None-Match": etag} if etag else None)
        status = int(result["status"])
        if status == 304 and etag:
            return {"status": APP_READ_NOT_MODIFIED, "etag": etag}
        read: AppConditionalRead[ProtectedDomainExport] = {
            "status": APP_READ_MODIFIED,
            "data": decode(ProtectedDomainExport, answer(status, result.get("body"), path)),
        }
        answered = header(result.get("headers"), "etag")
        if answered:
            read["etag"] = answered
        return read

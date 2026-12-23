"""The audit log export; the other calls are generated."""

from __future__ import annotations

from typing import TYPE_CHECKING, TypedDict

from ._wire import query_string
from .admin_audit_calls import AuditCalls, AuditExportFormat, AuditListOptions
from .transport import REQUEST_ID_HEADER, BinaryWriter, copy_stream

if TYPE_CHECKING:
    from .client import AdminClient

__all__ = [
    "AuditAdminClient",
    "AuditExport",
]

_EXPORT_KEYS = (
    "scope",
    "companySlug",
    "affectedTenantSlug",
    "since",
    "until",
    "actorKind",
    "actorReference",
    "action",
    "resourceType",
    "resourceId",
    "outcome",
    "correlationId",
    "environmentId",
    "changesOnly",
)


class AuditExport(TypedDict):
    """An export written to the caller's writer; ``requestId`` is "" when the server sent none."""

    contentType: str
    byteSize: int
    requestId: str


class AuditAdminClient(AuditCalls):
    """The tenant's audit log, and its export to a file."""

    def __init__(self, admin: AdminClient) -> None:
        super().__init__(admin)
        self._admin = admin

    def export_events(
        self, writer: BinaryWriter, options: AuditListOptions | None = None, format: AuditExportFormat = "json"
    ) -> AuditExport:
        """Stream the audit events matching ``options`` into ``writer`` as csv or json.

        On an error part way through, ``writer`` may hold a partial export.
        """
        if format not in ("csv", "json"):
            raise ValueError("custd: audit export format must be csv or json")
        given = options or {}
        query = {key: value for key, value in given.items() if key in _EXPORT_KEYS and isinstance(value, str | bool)}
        stream = self._admin.open_stream(
            "/api/v1/admin/audit/events/export" + query_string({**query, "format": format})
        )
        try:
            written, _ = copy_stream(stream, writer)
        finally:
            stream.body.close()
        return {
            "contentType": stream.headers.get("content-type", ""),
            "byteSize": written,
            "requestId": stream.headers.get(REQUEST_ID_HEADER, ""),
        }

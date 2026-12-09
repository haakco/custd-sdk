"""Subject exports under ``/api/v1/admin/subject-exports``: durable, asynchronous access and
portability exports of one opaque subject's data.

``company_slug`` lets a system administrator name the tenant (or set
``CustdClient(acting_company_slug=...)``); a tenant administrator acts on its own, and force, which
only a system administrator may call, always names it. A JSON null list decodes as empty.
"""

from __future__ import annotations

from typing import Literal, NotRequired, TypedDict

from ._wire import decode, query_string, request
from .client import AdminClient, BinaryWriter, quote_path, write_verified_download

SubjectExportDownloadScope = Literal["access", "portability"]
SubjectExportScope = Literal["access", "portability", "both"]
SubjectExportStatus = Literal["queued", "running", "complete", "failed", "cancelled", "expired"]


SUBJECT_EXPORTS_PATH = "/api/v1/admin/subject-exports"

SUBJECT_EXPORT_SCOPE_ACCESS: SubjectExportDownloadScope = "access"
SUBJECT_EXPORT_SCOPE_PORTABILITY: SubjectExportDownloadScope = "portability"
SUBJECT_EXPORT_SCOPE_BOTH: SubjectExportScope = "both"


class SubjectExportCreateRequest(TypedDict):
    opaqueSubjectId: str
    scope: SubjectExportScope
    idempotencyKey: str


class SubjectExport(TypedDict):
    id: str
    opaqueSubjectId: str
    scope: SubjectExportScope
    state: SubjectExportStatus
    idempotencyKey: str
    requestedAt: str
    expiresAt: str
    completedAt: NotRequired[str]
    error: NotRequired[str]
    lastProgressAt: NotRequired[str]


class SubjectExportListResponse(TypedDict):
    requests: list[SubjectExport]


class SubjectExportDownload(TypedDict):
    """A subject export bundle written to the caller's writer after its length and SHA-256 matched the
    server's headers; ``requestId`` is "" when the server sent none."""

    contentType: str
    checksumSha256: str
    byteSize: int
    requestId: str


class SubjectExportClient:
    def __init__(self, admin: AdminClient) -> None:
        self._admin = admin

    def create(self, body: SubjectExportCreateRequest, *, company_slug: str | None = None) -> SubjectExport:
        answer = request(
            self._admin, "POST", SUBJECT_EXPORTS_PATH, query={"companySlug": company_slug}, body=dict(body)
        )
        return decode(SubjectExport, answer)

    def list(self, *, limit: int | None = None, company_slug: str | None = None) -> SubjectExportListResponse:
        query = {"limit": limit, "companySlug": company_slug}
        return decode(SubjectExportListResponse, request(self._admin, "GET", SUBJECT_EXPORTS_PATH, query=query))

    def get(self, request_id: str, *, company_slug: str | None = None) -> SubjectExport:
        path = _export_path(request_id)
        return decode(SubjectExport, request(self._admin, "GET", path, query={"companySlug": company_slug}))

    def cancel(self, request_id: str, *, company_slug: str | None = None) -> SubjectExport:
        path = _export_path(request_id) + "/cancel"
        return decode(SubjectExport, request(self._admin, "POST", path, query={"companySlug": company_slug}))

    def download(
        self,
        request_id: str,
        scope: SubjectExportDownloadScope,
        writer: BinaryWriter,
        *,
        company_slug: str | None = None,
    ) -> SubjectExportDownload:
        """Stream one scope's bundle (access or portability) of a completed export into ``writer``.

        A response without a valid Content-Length and X-Checksum-SHA256 is refused before anything is
        written. When the copied bytes do not match them a ValueError is raised after the copy, so
        ``writer`` then holds an unverified bundle the caller must discard. An expired export answers 410:
        request a new export.
        """
        query = query_string({"scope": scope, "companySlug": company_slug})
        stream = self._admin.open_stream(f"/subject-exports/{quote_path(request_id)}/download{query}")
        return write_verified_download(stream, writer, "subject export download")

    def force(self, request_id: str, company_slug: str) -> SubjectExport:
        """Run a queued export now (system administrators only)."""
        path = _export_path(request_id) + "/force"
        return decode(SubjectExport, request(self._admin, "POST", path, query={"companySlug": company_slug}))


def _export_path(request_id: str) -> str:
    return f"{SUBJECT_EXPORTS_PATH}/{quote_path(request_id)}"

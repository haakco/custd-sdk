"""The subject export download; the other calls are generated."""

from __future__ import annotations

from typing import TYPE_CHECKING

from ._wire import query_string, segment
from .admin_subject_export_calls import SubjectExportCalls, SubjectExportDownloadScope
from .transport import BinaryWriter, VerifiedDownload, write_verified_download

if TYPE_CHECKING:
    from .client import AdminClient

__all__ = [
    "SubjectExportClient",
]


class SubjectExportClient(SubjectExportCalls):
    """Durable access and portability exports of one opaque subject's data."""

    def __init__(self, admin: AdminClient) -> None:
        super().__init__(admin)
        self._admin = admin

    def download(
        self,
        request_id: str,
        scope: SubjectExportDownloadScope,
        writer: BinaryWriter,
        *,
        company_slug: str | None = None,
    ) -> VerifiedDownload:
        """Stream one scope's bundle (access or portability) of a completed export into ``writer``.

        A response without a valid Content-Length and X-Checksum-SHA256 is refused before anything is
        written. When the copied bytes do not match them a ValueError is raised after the copy, so
        ``writer`` then holds an unverified bundle the caller must discard. An expired export answers 410:
        request a new export.
        """
        query = query_string({"scope": scope, "companySlug": company_slug})
        stream = self._admin.open_stream(f"/api/v1/admin/subject-exports/{segment(request_id)}/download{query}")
        return write_verified_download(stream, writer, "subject export download")

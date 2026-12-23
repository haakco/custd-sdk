"""The offboarding bundle download; the other calls are generated."""

from __future__ import annotations

from typing import TYPE_CHECKING

from ._wire import segment
from .admin_offboarding_calls import OffboardingCalls
from .transport import BinaryWriter, VerifiedDownload, write_verified_download

if TYPE_CHECKING:
    from .client import AdminClient

__all__ = [
    "OffboardingClient",
]


class OffboardingClient(OffboardingCalls):
    """Offboards a tenant: schedule, export, acknowledge and erase."""

    def __init__(self, admin: AdminClient) -> None:
        super().__init__(admin)
        self._admin = admin

    def download(self, request_uuid: str, writer: BinaryWriter) -> VerifiedDownload:
        """Stream the authenticated export bundle into ``writer``, hashing it as it copies.

        A response without a valid Content-Length and X-Checksum-SHA256 is refused before anything is
        written. When the copied bytes do not match them a ValueError is raised after the copy, so
        ``writer`` then holds an unverified bundle the caller must discard.
        """
        stream = self._admin.open_stream(f"/api/v1/admin/offboarding/requests/{segment(request_uuid)}/download")
        return write_verified_download(stream, writer, "offboarding download")

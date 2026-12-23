"""The report export download; the other calls are generated."""

from __future__ import annotations

from collections.abc import Mapping
from typing import TYPE_CHECKING, Any

from ._wire import AdminRequestOptions, answer_bytes, segment
from .errors import RequestError
from .reporting_calls import ReportingCalls
from .transport import TransportResult

if TYPE_CHECKING:
    from .client import AdminClient

__all__ = [
    "ReportingClient",
]


class ReportingClient(ReportingCalls):
    """Reports: dashboards, queries, prepared data and exports."""

    def __init__(self, admin: AdminClient) -> None:
        super().__init__(self)
        self._admin = admin

    def exchange(
        self,
        method: str,
        path: str,
        body: dict[str, Any] | bytes | None = None,
        headers: Mapping[str, str] | None = None,
        options: AdminRequestOptions | None = None,
    ) -> TransportResult:
        """Send one call; a connection that fails is a RequestError that says to retry."""
        try:
            return self._admin.exchange(method, path, body, headers, options)
        except RequestError:
            raise
        except Exception as error:
            raise RequestError(
                "custd: reporting transport unavailable",
                code="transport_unavailable",
                retryability="bounded",
            ) from error

    def download_export(self, export_id: str, artifact_id: str) -> bytes:
        """Download one file of a finished export, of at most 64 MiB."""
        path = f"/api/v1/reporting/exports/{segment(export_id)}/artifacts/{segment(artifact_id)}"
        data = answer_bytes(self.exchange("GET", path), path)
        if len(data) > 64 * 1024 * 1024:
            raise ValueError("custd: report export download exceeds 64 MiB")
        return data

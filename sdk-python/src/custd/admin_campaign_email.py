"""Campaign contacts as CSV files; the other calls are generated."""

from __future__ import annotations

from dataclasses import dataclass
from typing import TYPE_CHECKING

from ._wire import answer, decode, query_string, segment
from .admin_campaign_email_calls import CampaignContactCSVImport, CampaignEmailCalls
from .errors import RequestError
from .transport import header

if TYPE_CHECKING:
    from .client import AdminClient

__all__ = [
    "CampaignContactCSVExport",
    "CampaignContactCSVImportError",
    "CampaignEmailAdminClient",
]


class CampaignContactCSVImportError(RequestError):
    def __init__(self, result: CampaignContactCSVImport, request_id: str | None) -> None:
        super().__init__("custd: campaign contact CSV import refused", status=422, request_id=request_id)
        self.result = result


@dataclass(frozen=True)
class CampaignContactCSVExport:
    content: bytes
    next_after: str = ""


class CampaignEmailAdminClient(CampaignEmailCalls):
    """Campaign email: contacts, newsletters, journeys and their results."""

    def __init__(self, admin: AdminClient) -> None:
        super().__init__(admin)
        self._admin = admin

    def import_contacts_csv(self, company_slug: str, content: bytes) -> CampaignContactCSVImport:
        """Import one atomic CSV batch without updating consent."""
        path = f"/api/v1/campaign-email/contacts/{segment(company_slug)}/import"
        raw = self._admin.exchange("POST", path, content, {"Content-Type": "text/csv"})
        status = int(raw["status"])
        body = raw.get("body")
        if status == 422:
            try:
                payload = answer(200, body, path)
            except ValueError:
                payload = None
            if isinstance(payload, dict) and "refusals" in payload:
                raise CampaignContactCSVImportError(
                    decode(CampaignContactCSVImport, payload),
                    header(raw.get("headers"), "x-request-id") or None,
                )
        return decode(CampaignContactCSVImport, answer(status, body, path))

    def export_contacts_csv(self, company_slug: str, after: str = "") -> CampaignContactCSVExport:
        """Read the unmodified CSV bytes and the opaque cursor for the next page."""
        path = f"/api/v1/campaign-email/contacts/{segment(company_slug)}/export"
        raw = self._admin.exchange("GET", path + query_string({"after": after}), headers={"Accept": "text/csv"})
        body = raw.get("body")
        if int(raw["status"]) >= 400:
            answer(int(raw["status"]), body, path)
        if not isinstance(body, bytes):
            raise ValueError("custd: campaign contact CSV export response must contain bytes")
        return CampaignContactCSVExport(body, header(raw.get("headers"), "x-custd-next-cursor"))

    def export_campaign_message_archives(
        self,
        company_slug: str,
        *,
        recipient: str = "",
        delivery_uuid: str = "",
    ) -> bytes:
        """Export archived campaign messages as NDJSON bytes."""
        path = f"/api/v1/campaign-email/archives/{segment(company_slug)}/export"
        raw = self._admin.exchange(
            "GET",
            path + query_string({"recipient": recipient, "deliveryUuid": delivery_uuid}),
            headers={"Accept": "application/x-ndjson"},
        )
        body = raw.get("body")
        if int(raw["status"]) >= 400:
            answer(int(raw["status"]), body, path)
        if not isinstance(body, bytes):
            raise ValueError("custd: campaign message archive export response must contain bytes")
        return body

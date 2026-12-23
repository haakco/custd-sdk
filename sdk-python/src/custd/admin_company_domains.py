"""Company domains, until the description names the companySlug these calls take."""

from __future__ import annotations

from typing import TYPE_CHECKING

from ._wire import decode, segment, send
from .admin_company_domain_types import CompanyDomain, CompanyDomainCreateRequest, CompanyDomainList, DomainTakeover

if TYPE_CHECKING:
    from .client import AdminClient

__all__ = [
    "CompanyDomainAdminClient",
]

_PATH = "/api/v1/domains"


class CompanyDomainAdminClient:
    def __init__(self, admin: AdminClient) -> None:
        self._admin = admin

    def list(self, *, company_slug: str | None = None) -> CompanyDomainList:
        """Every domain of the company, by name."""
        return decode(CompanyDomainList, self._send("GET", _PATH, company_slug))

    def add(self, body: CompanyDomainCreateRequest, *, company_slug: str | None = None) -> CompanyDomain:
        """Ask to prove a domain and return the TXT record to publish.

        A domain the company already has is returned as it is.
        """
        return decode(CompanyDomain, self._send("POST", _PATH, company_slug, dict(body)))

    def get(self, domain_uuid: str, *, company_slug: str | None = None) -> CompanyDomain:
        return decode(CompanyDomain, self._send("GET", _domain_path(domain_uuid), company_slug))

    def check(self, domain_uuid: str, *, company_slug: str | None = None) -> CompanyDomain:
        """Look the record up now. A missing record never unproves a proven domain."""
        return decode(CompanyDomain, self._send("POST", _domain_path(domain_uuid) + "/check", company_slug))

    def remove(self, domain_uuid: str, *, company_slug: str | None = None) -> None:
        """Remove a domain. Names already in use keep working; new names under it need a proof again."""
        self._send("DELETE", _domain_path(domain_uuid), company_slug)

    def approve(self, domain_uuid: str, *, company_slug: str | None = None) -> CompanyDomain:
        """Prove a domain on staff confirmation, for a company that cannot publish to its DNS."""
        return decode(CompanyDomain, self._send("POST", _domain_path(domain_uuid) + "/approval", company_slug))

    def withdraw_approval(self, domain_uuid: str, *, company_slug: str | None = None) -> CompanyDomain:
        """Withdraw a staff approval; a domain proven by its record stays proven."""
        return decode(CompanyDomain, self._send("DELETE", _domain_path(domain_uuid) + "/approval", company_slug))

    def preview_takeover(self, domain_uuid: str, *, company_slug: str | None = None) -> DomainTakeover:
        """The names under the domain another company holds and whether each can be taken. It changes nothing."""
        return decode(DomainTakeover, self._send("GET", _domain_path(domain_uuid) + "/take-over", company_slug))

    def take_over(self, domain_uuid: str, *, company_slug: str | None = None) -> DomainTakeover:
        """Take the names under the domain another company holds, when its own record is gone.

        The domain's record must be found in DNS now. Holdings that cannot be taken carry a refusal;
        repeating a takeover resumes one left part done.
        """
        return decode(DomainTakeover, self._send("POST", _domain_path(domain_uuid) + "/take-over", company_slug))

    def _send(self, method: str, path: str, company_slug: str | None, body: dict[str, object] | None = None) -> object:
        return send(self._admin, method, path, query={"companySlug": company_slug}, body=body)


def _domain_path(domain_uuid: str) -> str:
    return f"{_PATH}/{segment(domain_uuid)}"

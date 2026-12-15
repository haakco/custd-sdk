"""Company domains.

A domain a company proves it controls in DNS, such as avantetravel.co.za, lets every name under it
work on apps, sign-in, reply email and Site Insights without its own proof.
``client.admin.domains`` acts on the caller's company and needs ``sites.manage``; a platform
operator names another company with ``company_slug``. ``approve`` and ``withdraw_approval`` need
``platform.sites.approve``.
"""

from __future__ import annotations

from typing import Literal, NotRequired, TypedDict

from ._wire import decode, request
from .client import AdminClient, quote_path

CompanyDomainScope = Literal["domain", "name"]
CompanyDomainState = Literal["proven", "unproven"]
CompanyDomainProofMethod = Literal["dns", "operator"]

# Prove the registrable domain, so one record covers every name under it. The default.
COMPANY_DOMAIN_SCOPE_DOMAIN: CompanyDomainScope = "domain"
# Prove only the name given, for a company that cannot edit its parent's DNS.
COMPANY_DOMAIN_SCOPE_NAME: CompanyDomainScope = "name"

COMPANY_DOMAIN_STATE_PROVEN: CompanyDomainState = "proven"
COMPANY_DOMAIN_STATE_UNPROVEN: CompanyDomainState = "unproven"

# Proven by its DNS record.
COMPANY_DOMAIN_PROOF_METHOD_DNS: CompanyDomainProofMethod = "dns"
# Proven on staff confirmation.
COMPANY_DOMAIN_PROOF_METHOD_OPERATOR: CompanyDomainProofMethod = "operator"

# 422: the name is not a full domain name.
COMPANY_DOMAIN_NAME_INVALID_CODE = "company_domain_name_invalid"
# 422: the name is a shared ending such as co.za, which nobody owns.
COMPANY_DOMAIN_PUBLIC_SUFFIX_CODE = "company_domain_public_suffix"
# 422: the name is one of Custd's own.
COMPANY_DOMAIN_PLATFORM_NAME_CODE = "company_domain_platform_name"
# 422: the scope is neither domain nor name.
COMPANY_DOMAIN_SCOPE_INVALID_CODE = "company_domain_scope_invalid"
# 404: the company has no such domain.
COMPANY_DOMAIN_NOT_FOUND_CODE = "company_domain_not_found"

_PATH = "/api/v1/domains"


class CompanyDomainRecord(TypedDict):
    """The one DNS record that proves a domain; ``type`` is always TXT."""

    type: Literal["TXT"]
    name: str
    value: str


class CompanyDomain(TypedDict):
    """A domain a company has proven, or asked to prove.

    ``provenAt`` and ``provenBy`` are present once it is proven; ``lastCheckFailure`` says what the
    last lookup saw when it found no record.
    """

    companyDomainUuid: str
    name: str
    state: CompanyDomainState
    provenAt: NotRequired[str]
    provenBy: NotRequired[CompanyDomainProofMethod]
    lastCheckedAt: NotRequired[str]
    lastCheckFailure: NotRequired[str]
    record: CompanyDomainRecord
    createdAt: str


class CompanyDomainList(TypedDict):
    """Every domain of the company, by name."""

    domains: list[CompanyDomain]


class CompanyDomainCreateRequest(TypedDict):
    """``name`` may be any name under the domain, such as www.example.co.za."""

    name: str
    scope: NotRequired[CompanyDomainScope]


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

    def _send(self, method: str, path: str, company_slug: str | None, body: dict[str, object] | None = None) -> object:
        return request(self._admin, method, path, query={"companySlug": company_slug}, body=body)


def _domain_path(domain_uuid: str) -> str:
    return f"{_PATH}/{quote_path(domain_uuid)}"

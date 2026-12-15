"""Staff domain release.

HaakCo staff see every company's holdings of an exact name and release the ones one company holds,
so another company can prove and hold it. ``client.admin.domain_releases`` needs
``platform.domains.release``.
"""

from __future__ import annotations

from typing import Literal, NotRequired, TypedDict

from ._wire import decode, request
from .client import AdminClient

DomainHoldingSurface = Literal["app", "sign_in", "reply_email", "company_domain"]
DomainHoldingState = Literal["held", "releasing", "released"]
DomainHoldingInUse = Literal["dns_points_here", "mail_routes_here", "people_sign_in", "resolver_unavailable"]

DOMAIN_HOLDING_SURFACE_APP: DomainHoldingSurface = "app"
DOMAIN_HOLDING_SURFACE_SIGN_IN: DomainHoldingSurface = "sign_in"
DOMAIN_HOLDING_SURFACE_REPLY_EMAIL: DomainHoldingSurface = "reply_email"
DOMAIN_HOLDING_SURFACE_COMPANY_DOMAIN: DomainHoldingSurface = "company_domain"

DOMAIN_HOLDING_STATE_HELD: DomainHoldingState = "held"
DOMAIN_HOLDING_STATE_RELEASING: DomainHoldingState = "releasing"
DOMAIN_HOLDING_STATE_RELEASED: DomainHoldingState = "released"

DOMAIN_HOLDING_IN_USE_DNS_POINTS_HERE: DomainHoldingInUse = "dns_points_here"
DOMAIN_HOLDING_IN_USE_MAIL_ROUTES_HERE: DomainHoldingInUse = "mail_routes_here"
DOMAIN_HOLDING_IN_USE_PEOPLE_SIGN_IN: DomainHoldingInUse = "people_sign_in"
# The name's DNS could not be read, so whether it is in use is unknown.
DOMAIN_HOLDING_IN_USE_RESOLVER_UNAVAILABLE: DomainHoldingInUse = "resolver_unavailable"

# 409: the name's DNS still sends traffic, mail or sign-ins here; nothing was released.
DOMAIN_IN_USE_CODE = "domain_in_use"
# 503: the name's DNS could not be read; nothing was released.
DOMAIN_ROUTE_UNKNOWN_CODE = "domain_route_unknown"
# 404: the company holds no part of the name.
DOMAIN_NOT_HELD_CODE = "domain_not_held"
# 400: a release needs a reason.
DOMAIN_RELEASE_REASON_REQUIRED_CODE = "domain_release_reason_required"
# 503: a surface could not say who holds the name; retry.
DOMAIN_HOLDERS_UNAVAILABLE_CODE = "domain_holders_unavailable"
# 503: a surface could not release its holding; retry to finish the release.
DOMAIN_RELEASE_UNAVAILABLE_CODE = "domain_release_unavailable"

_HOLDERS_PATH = "/api/v1/admin/domain-holders"
_RELEASES_PATH = "/api/v1/admin/domain-releases"


class DomainHolding(TypedDict):
    """One company's hold of a name on one surface.

    ``reference`` is the surface's own id for it; ``stops`` says what stops working for the holder and
    ``permanent`` what cannot be undone, if anything. ``inUse`` and ``inUseDetail`` say why it cannot
    be released now.
    """

    companySlug: str
    companyName: str
    surface: DomainHoldingSurface
    reference: str
    state: DomainHoldingState
    inUse: NotRequired[DomainHoldingInUse]
    inUseDetail: NotRequired[str]
    stops: str
    permanent: NotRequired[str]


class DomainHolderList(TypedDict):
    """Every company's holdings of one exact name."""

    name: str
    holders: list[DomainHolding]


class DomainReleaseRequest(TypedDict):
    """Release every holding ``companySlug`` has of the exact ``name``; names under it are not released.

    ``reason`` (1 to 512 characters) is shown to the holder in its activity.
    """

    name: str
    companySlug: str
    reason: str


class DomainRelease(TypedDict):
    """The company's holdings of the name after the release."""

    name: str
    companySlug: str
    holdings: list[DomainHolding]


class DomainReleaseAdminClient:
    def __init__(self, admin: AdminClient) -> None:
        self._admin = admin

    def list_domain_holders(self, name: str) -> DomainHolderList:
        """Every company's holdings of the exact name. It changes nothing, so it is the dry run of a release."""
        return decode(DomainHolderList, request(self._admin, "GET", _HOLDERS_PATH, query={"name": name}))

    def release_domain(self, body: DomainReleaseRequest) -> DomainRelease:
        """Release every holding the company has of the name.

        ``DOMAIN_IN_USE_CODE`` and ``DOMAIN_ROUTE_UNKNOWN_CODE`` release nothing; repeating a release
        finishes one left part done.
        """
        return decode(DomainRelease, request(self._admin, "POST", _RELEASES_PATH, body=dict(body)))

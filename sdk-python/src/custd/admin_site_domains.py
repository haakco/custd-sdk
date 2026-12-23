"""The site domain calls whose description is not complete yet; the others are generated."""

from typing import Literal, NotRequired, TypedDict

from ._wire import decode, segment, send
from .admin_site_domain_calls import (
    ExtendSiteDomainMoveRequest,
    SiteDomainCalls,
    SiteDomainMove,
    SiteTrafficCount,
    SiteTrafficCoverage,
    SiteTrafficCrawler,
    StartSiteDomainMoveRequest,
)

__all__ = [
    "SITE_REFERRER_CLASS_AI",
    "SITE_REFERRER_CLASS_OTHER",
    "SITE_REFERRER_CLASS_SEARCH",
    "SITE_REFERRER_CLASS_SOCIAL",
    "SITE_TRAFFIC_DAY_COMPLETE",
    "SITE_TRAFFIC_DAY_MISSING",
    "SITE_TRAFFIC_DAY_PARTIAL",
    "SITE_TRAFFIC_OTHER_KEY",
    "SiteDomainAdminClient",
    "SiteReferrerClass",
    "SiteTraffic",
    "SiteTrafficDay",
    "SiteTrafficDayCoverage",
    "SiteTrafficReferrer",
    "SiteTrafficReferrerClass",
    "SiteTrafficSlowPath",
    "SiteTrafficSlowPathDay",
    "SiteTrafficTotals",
]

SiteReferrerClass = Literal["search", "ai", "social", "other"]
SiteTrafficDayCoverage = Literal["complete", "partial", "missing"]
# How much of one day's access logs were read.
SITE_TRAFFIC_DAY_COMPLETE: SiteTrafficDayCoverage = "complete"
SITE_TRAFFIC_DAY_PARTIAL: SiteTrafficDayCoverage = "partial"
SITE_TRAFFIC_DAY_MISSING: SiteTrafficDayCoverage = "missing"
# What kind of site referred a request.
SITE_REFERRER_CLASS_SEARCH: SiteReferrerClass = "search"
SITE_REFERRER_CLASS_AI: SiteReferrerClass = "ai"
SITE_REFERRER_CLASS_SOCIAL: SiteReferrerClass = "social"
SITE_REFERRER_CLASS_OTHER: SiteReferrerClass = "other"
# The key (or path) that collects the rows beyond each day's top rows.
SITE_TRAFFIC_OTHER_KEY = "(other)"


class SiteTrafficTotals(TypedDict):
    """The range's totals; percentiles are absent without a request."""

    requests: int
    bytes: int
    notFound: int
    p50Ms: NotRequired[int]
    p95Ms: NotRequired[int]
    p99Ms: NotRequired[int]


class SiteTrafficDay(TypedDict):
    """One UTC day, YYYY-MM-DD; its numbers are absent when no hour of it was read."""

    date: str
    coverage: SiteTrafficDayCoverage
    hoursRead: int
    hoursPartial: int
    hoursFailed: int
    hoursMissing: int
    requests: NotRequired[int]
    bytes: NotRequired[int]
    notFound: NotRequired[int]


class SiteTrafficSlowPathDay(TypedDict):
    """One UTC day of response times for one slow path."""

    date: str
    requests: int
    p50Ms: int
    p95Ms: int
    p99Ms: int
    maxMs: int
    errorCount: NotRequired[int]


class SiteTrafficSlowPath(TypedDict):
    path: str
    requests: int
    p95Ms: int
    maxMs: int
    method: NotRequired[str]
    p50Ms: NotRequired[int]
    p99Ms: NotRequired[int]
    peakAt: NotRequired[str]
    peakP95Ms: NotRequired[int]
    errorCount: NotRequired[int]
    days: NotRequired[list[SiteTrafficSlowPathDay]]


# "class" is a Python keyword, so the referrer shapes use the functional form.
SiteTrafficReferrerClass = TypedDict("SiteTrafficReferrerClass", {"class": SiteReferrerClass, "requests": int})
SiteTrafficReferrer = TypedDict("SiteTrafficReferrer", {"class": SiteReferrerClass, "domain": str, "requests": int})
# "from" is a Python keyword, so the range's shared fields use the functional form.
_SiteTrafficRange = TypedDict(
    "_SiteTrafficRange",
    {"domainUuid": str, "from": str, "to": str, "generatedAt": str, "coverage": SiteTrafficCoverage},
)


class SiteTraffic(_SiteTrafficRange):
    """A domain's access-log traffic over UTC days ``from``..``to``; ``totals`` is absent when no hour was read."""

    days: list[SiteTrafficDay]
    statusClasses: list[SiteTrafficCount]
    notFoundPaths: list[SiteTrafficCount]
    slowPaths: list[SiteTrafficSlowPath]
    countries: list[SiteTrafficCount]
    referrerClasses: list[SiteTrafficReferrerClass]
    referrers: list[SiteTrafficReferrer]
    crawlers: list[SiteTrafficCrawler]
    totals: NotRequired[SiteTrafficTotals]


class SiteDomainAdminClient(SiteDomainCalls):
    """The domains Site Insights watches."""

    def start_domain_move(
        self, domain_uuid: str, request: StartSiteDomainMoveRequest, *, company_slug: str | None = None
    ) -> SiteDomainMove:
        """Start tracking a move in, a move out or a nameserver change (201)."""
        return decode(
            SiteDomainMove,
            send(self._api, "POST", _moves_path(domain_uuid), query={"companySlug": company_slug}, body=request),
        )

    def get_domain_move(self, domain_uuid: str, move_uuid: str, *, company_slug: str | None = None) -> SiteDomainMove:
        """Return one move with its steps, warnings and what changed."""
        path = _moves_path(domain_uuid) + "/" + segment(move_uuid)
        return decode(SiteDomainMove, send(self._api, "GET", path, query={"companySlug": company_slug}))

    def extend_domain_move(
        self,
        domain_uuid: str,
        move_uuid: str,
        request: ExtendSiteDomainMoveRequest,
        *,
        company_slug: str | None = None,
    ) -> SiteDomainMove:
        """Give an active move more time before it expires."""
        path = _moves_path(domain_uuid) + "/" + segment(move_uuid) + "/extend"
        return decode(SiteDomainMove, send(self._api, "POST", path, query={"companySlug": company_slug}, body=request))

    def cancel_domain_move(
        self, domain_uuid: str, move_uuid: str, *, company_slug: str | None = None
    ) -> SiteDomainMove:
        """Stop tracking an active move."""
        path = _moves_path(domain_uuid) + "/" + segment(move_uuid) + "/cancel"
        return decode(SiteDomainMove, send(self._api, "POST", path, query={"companySlug": company_slug}))

    def get_traffic(
        self,
        domain_uuid: str,
        from_day: str | None = None,
        to_day: str | None = None,
        *,
        company_slug: str | None = None,
    ) -> SiteTraffic:
        """Return the domain's access-log traffic over UTC days (YYYY-MM-DD); the server picks the default range."""
        path = f"/api/v1/site-domains/{segment(domain_uuid)}/traffic"
        query = {"from": from_day, "to": to_day, "companySlug": company_slug}
        return decode(SiteTraffic, send(self._api, "GET", path, query=query))


def _moves_path(domain_uuid: str) -> str:
    return f"/api/v1/site-domains/{segment(domain_uuid)}/moves"

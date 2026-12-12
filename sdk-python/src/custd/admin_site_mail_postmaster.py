"""Google Postmaster Tools spam-rate readings and freshness summary for a domain."""

from __future__ import annotations

from typing import Literal, NotRequired, TypedDict

# Status of a single daily Google Postmaster reading.
SitePostmasterReadingStatus = Literal["ok", "no_data"]

# Overall Google Postmaster summary status for a domain.
SitePostmasterStatus = Literal["ok", "no_data", "stale", "not_enrolled"]


class SitePostmasterReadingRequest(TypedDict):
    """One daily Google Postmaster Tools spam-rate reading."""

    metricDate: str
    status: SitePostmasterReadingStatus
    spamRate: NotRequired[float]
    polledAt: str


class SitePostmasterDay(TypedDict):
    """One UTC day's Google Postmaster Tools reading."""

    date: str
    status: SitePostmasterReadingStatus
    spamRate: NotRequired[float]
    polledAt: str


class SitePostmasterSummary(TypedDict):
    """Kept Google Postmaster Tools summary for a domain.

    ``lastPolledAt`` is absent until the first Postmaster poll.
    """

    domainUuid: str
    status: SitePostmasterStatus
    stale: bool
    lastPolledAt: NotRequired[str]
    latestMetricDate: NotRequired[str]
    latestSpamRate: NotRequired[float]
    days: list[SitePostmasterDay]

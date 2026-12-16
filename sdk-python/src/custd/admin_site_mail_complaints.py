"""Summary mail complaint reports kept for a domain over the last 90 days."""

from __future__ import annotations

from typing import Literal, NotRequired, TypedDict

# Mailbox provider or feedback loop source.
MailComplaintProvider = Literal["yahoo", "microsoft_jmrp", "other"]


class SiteMailComplaintRequest(TypedDict):
    """One summary mail complaint report for a domain.

    Raw messages, subjects, bodies, and recipient addresses are never accepted or kept.
    """

    reportKey: str
    provider: MailComplaintProvider
    incidents: int
    reportedDomains: NotRequired[list[str]]
    reportedAt: NotRequired[str]


class SiteMailComplaintDay(TypedDict):
    """Mail complaint totals for one UTC day, as YYYY-MM-DD."""

    date: str
    reports: int
    incidents: int


class SiteMailComplaintRecord(TypedDict):
    """One kept mail complaint summary record."""

    reportKey: str
    provider: MailComplaintProvider
    incidents: int
    reportedDomains: list[str]
    reportedAt: NotRequired[str]
    receivedAt: str


class SiteMailComplaints(TypedDict):
    """Kept mail complaint summary for a domain over the last 90 days.

    ``lastReceivedAt`` is absent until the first complaint report.
    """

    domainUuid: str
    lastReceivedAt: NotRequired[str]
    totalIncidents: int
    days: list[SiteMailComplaintDay]
    recent: list[SiteMailComplaintRecord]

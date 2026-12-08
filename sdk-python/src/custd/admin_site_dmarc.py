"""The DMARC reports mailbox providers send about a domain."""

from __future__ import annotations

from typing import Literal, NotRequired, TypedDict

# What a receiver did with messages.
DMARCDisposition = Literal["none", "quarantine", "reject"]


class DMARCSource(TypedDict):
    """One server a receiver saw sending as the domain; ``address`` is its IP address."""

    address: str
    messages: int
    disposition: DMARCDisposition
    dkimAligned: bool
    spfAligned: bool


class SiteDMARCReportRequest(TypedDict):
    """One aggregate report; ``reportKey`` identifies it and ``policyDomain`` must be the domain."""

    reportKey: str
    policyDomain: str
    reporter: str
    periodStart: str
    periodEnd: str
    sources: list[DMARCSource]


class DMARCTotals(TypedDict):
    """Message counts. One passed when DKIM or SPF aligned."""

    messages: int
    passed: int
    quarantined: int
    rejected: int


class DMARCDay(DMARCTotals):
    """The reports for one UTC day, as YYYY-MM-DD."""

    date: str
    reports: int


class DMARCSourceTotals(DMARCTotals):
    """One sending address across the kept reports."""

    address: str


class SiteDMARCReports(TypedDict):
    """What receivers reported. A day without a report is absent: no data is not a pass.

    ``lastReceivedAt`` is absent until the first report.
    """

    domainUuid: str
    lastReceivedAt: NotRequired[str]
    days: list[DMARCDay]
    sources: list[DMARCSourceTotals]

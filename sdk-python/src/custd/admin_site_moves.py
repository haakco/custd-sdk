"""Tracked domain moves and the history of a domain's registration."""

from __future__ import annotations

from typing import Literal, NotRequired, TypedDict

from .admin_site_dns import DNSExpectation, SiteDNSSnapshot

SiteDomainMoveDirection = Literal["move_in", "move_out", "nameserver_change"]
SiteDomainMoveState = Literal["active", "completed", "expired", "cancelled"]
SiteDomainMoveWarningCode = Literal["high_ttl", "dropped_record", "mail_dropped", "stale_ds", "regressed"]


class SiteDomainMoveStep(TypedDict):
    key: str
    label: str
    done: bool
    detail: NotRequired[str]
    completedAt: NotRequired[str]
    ttlRemainingSeconds: NotRequired[int]


class SiteDomainMoveWarning(TypedDict):
    code: SiteDomainMoveWarningCode
    message: str
    detectedAt: str


class SiteDomainMoveDiffRecord(TypedDict):
    """One record set whose contents differ between the snapshots before and after the move."""

    host: str
    recordType: str
    before: list[str]
    after: list[str]


class SiteDomainMove(TypedDict):
    """A tracked move; it completes after ``requiredMatches`` checks in a row see the expected records."""

    uuid: str
    domainUuid: str
    direction: SiteDomainMoveDirection
    state: SiteDomainMoveState
    expectedRecords: list[DNSExpectation]
    steps: list[SiteDomainMoveStep]
    warnings: list[SiteDomainMoveWarning]
    consecutiveMatches: int
    requiredMatches: int
    startedAt: str
    expiresAt: str
    lastCheckedAt: NotRequired[str]
    completedAt: NotRequired[str]
    beforeSnapshot: NotRequired[SiteDNSSnapshot]
    afterSnapshot: NotRequired[SiteDNSSnapshot]
    diff: NotRequired[list[SiteDomainMoveDiffRecord]]


class SiteDomainMoveList(TypedDict):
    """A domain's moves, newest first."""

    moves: list[SiteDomainMove]


class StartSiteDomainMoveRequest(TypedDict):
    """``durationHours`` defaults to 72 (at most 336) and ``requiredMatches`` to 3 (at most 10)."""

    direction: SiteDomainMoveDirection
    expectedRecords: list[DNSExpectation]
    durationHours: NotRequired[int]
    requiredMatches: NotRequired[int]


class ExtendSiteDomainMoveRequest(TypedDict):
    """``addHours`` is 1 to 168."""

    addHours: int


class SiteRegistrationPeriod(TypedDict):
    """A stretch of time during which the domain's registration stayed the same.

    ``fromStart`` marks the reading when watching began, which may be older than ``startedAt``.
    ``endedAt`` is absent while it is the current one.
    """

    domain: str
    statuses: list[str]
    nameservers: list[str]
    fromStart: bool
    startedAt: str
    confirmedAt: str
    endedAt: NotRequired[str]
    registrar: NotRequired[str]
    createdAt: NotRequired[str]
    expiresAt: NotRequired[str]
    source: NotRequired[str]


class SiteRegistrationHistory(TypedDict):
    """A domain's registration history, newest first."""

    periods: list[SiteRegistrationPeriod]

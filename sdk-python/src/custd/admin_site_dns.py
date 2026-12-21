"""A domain's DNS check: what its own nameservers publish for the website and mail."""

from __future__ import annotations

from typing import Literal, NotRequired, TypedDict

SiteDNSCheckState = Literal["queued", "running", "completed", "failed"]
SiteDNSPurpose = Literal["delegation", "website", "mail", "spf", "dmarc", "dkim", "safety"]
SiteDNSRecordType = Literal[
    "A", "AAAA", "CNAME", "MX", "NS", "SOA", "TXT", "CAA", "DS", "DNSKEY", "RRSIG"
]
# unknown means no server gave an answer; never read it as missing.
SiteDNSOutcome = Literal["found", "missing", "unknown"]
SiteDNSAnswerStatus = Literal["answer", "no_such_name", "no_records", "server_failure", "timeout"]
SiteDNSExpectationRecordType = Literal["A", "AAAA", "CNAME", "MX", "NS", "TXT"]
# exact wants exactly the declared values and no others of that type; spf wants one policy that
# lets every declared sender through; dmarc wants one valid policy with every declared tag.
SiteDNSMatch = Literal["exact", "spf", "dmarc"]
# unknown means no server gave an answer; never read it as missing.
SiteDNSExpectationResult = Literal["pending", "matched", "different", "missing", "unknown"]
# SPF and DMARC are their TXT policies, followed apart from a name's other TXT records.
SiteDNSRecordKind = Literal[
    "A", "AAAA", "CNAME", "MX", "NS", "TXT", "SPF", "DMARC", "CAA", "DS", "DNSKEY"
]
# steady is every server giving the same answer; mixed is servers disagreeing, with everything they
# gave in contents; rotating is an address changing inside the pool in contents.
SiteDNSAnswerState = Literal["steady", "mixed", "rotating"]


class SiteDNSRecord(TypedDict):
    recordType: SiteDNSRecordType
    content: str
    ttlSeconds: int


class SiteDNSAnswer(TypedDict):
    """What one DNS server, named by ``source``, returned."""

    source: str
    authoritative: bool
    status: SiteDNSAnswerStatus
    records: list[SiteDNSRecord]


class SiteDNSLookup(TypedDict):
    """One name and record type; ``agreed`` is false when the servers gave different records."""

    purpose: SiteDNSPurpose
    host: str
    recordType: SiteDNSRecordType
    outcome: SiteDNSOutcome
    records: list[SiteDNSRecord]
    agreed: bool
    answers: list[SiteDNSAnswer]


class SiteDNSHealth(TypedDict):
    """Delegation, DNSSEC, CAA, and nameserver safety observations for one DNS check."""

    parentNameservers: NotRequired[list[str]]
    zoneNameservers: NotRequired[list[str]]
    glueMatched: NotRequired[bool]
    authoritativeAll: NotRequired[bool]
    soaAgreed: NotRequired[bool]
    distinctNetworks: NotRequired[int]
    openRecursion: NotRequired[list[str]]
    openAxfr: NotRequired[list[str]]
    danglingCnames: NotRequired[list[str]]
    dnssecSigned: NotRequired[bool]
    dsMatchesDnskey: NotRequired[bool]
    rrsigEarliestExpiry: NotRequired[str]
    dnssecAlgorithms: NotRequired[str]
    caaIssuers: NotRequired[list[str]]


class SiteDNSSnapshot(TypedDict):
    checkedAt: str
    lookups: list[SiteDNSLookup]
    health: NotRequired[SiteDNSHealth]


class SiteDNSCheck(TypedDict):
    """A domain's DNS check; ``snapshot`` is the last completed reading, absent before the first."""

    domainUuid: str
    state: SiteDNSCheckState
    lastFailure: NotRequired[str]
    snapshot: NotRequired[SiteDNSSnapshot]


class DNSExpectation(TypedDict):
    """One record set the domain should publish; ``host`` is the domain or a name beneath it.

    ``values`` are record contents for exact, senders such as include:x or ip4:x for spf, and tags
    such as rua=mailto:x for dmarc, which alone may have none.
    """

    host: str
    recordType: SiteDNSExpectationRecordType
    match: SiteDNSMatch
    values: list[str]


class SiteDNSExpectation(DNSExpectation):
    """A declared record; ``observed`` and ``since`` describe the last definite result."""

    result: SiteDNSExpectationResult
    observed: list[str]
    since: NotRequired[str]
    checkedAt: NotRequired[str]


class SiteDNSExpectationsRequest(TypedDict):
    """Replaces a domain's declared records; an empty list removes them all."""

    expectations: list[DNSExpectation]


class SiteDNSExpectationList(TypedDict):
    expectations: list[SiteDNSExpectation]


class SiteDNSPeriod(TypedDict):
    """A stretch of time during which one record's answer stayed the same.

    ``contents`` is empty while there was no record. ``fromStart`` marks the answer when watching
    began, which may be older than ``startedAt``. ``confirmedAt`` is the last check that saw the
    answer, and ``endedAt`` is absent while it is the current one.
    """

    host: str
    recordKind: SiteDNSRecordKind
    contents: list[str]
    state: SiteDNSAnswerState
    fromStart: bool
    startedAt: str
    confirmedAt: str
    endedAt: NotRequired[str]


class SiteDNSHistory(TypedDict):
    """A domain's record history, newest first."""

    periods: list[SiteDNSPeriod]

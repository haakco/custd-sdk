"""A domain's DNS check: what its own nameservers publish for the website and mail."""

from __future__ import annotations

from typing import Literal, NotRequired, TypedDict

SiteDNSCheckState = Literal["queued", "running", "completed", "failed"]
SiteDNSPurpose = Literal["delegation", "website", "mail", "spf", "dmarc", "dkim"]
SiteDNSRecordType = Literal["A", "AAAA", "CNAME", "MX", "NS", "SOA", "TXT"]
# unknown means no server gave an answer; never read it as missing.
SiteDNSOutcome = Literal["found", "missing", "unknown"]
SiteDNSAnswerStatus = Literal["answer", "no_such_name", "no_records", "server_failure", "timeout"]
SiteDNSExpectationRecordType = Literal["A", "AAAA", "CNAME", "MX", "NS", "TXT"]
# exact wants exactly the declared values and no others of that type; spf wants one policy that
# lets every declared sender through; dmarc wants one valid policy with every declared tag.
SiteDNSMatch = Literal["exact", "spf", "dmarc"]
# unknown means no server gave an answer; never read it as missing.
SiteDNSExpectationResult = Literal["pending", "matched", "different", "missing", "unknown"]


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


class SiteDNSSnapshot(TypedDict):
    checkedAt: str
    lookups: list[SiteDNSLookup]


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

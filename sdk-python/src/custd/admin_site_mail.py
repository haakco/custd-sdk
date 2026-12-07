"""A domain's mail check: its mail servers and the addresses it sends from."""

from __future__ import annotations

from typing import Literal, NotRequired, TypedDict

from .admin_site_dns import SiteDNSCheckState

# For a mail server: address is its name having an address of its own, not an alias; encryption is
# it offering encryption with a certificate for its name. For a sending address: reverse-dns gives
# its name, forward-dns gives the address back, and blocklist-* is it not being on that list.
SiteMailCheckKind = Literal[
    "address", "encryption", "reverse-dns", "forward-dns", "blocklist-nordspam", "blocklist-psbl"
]
# unknown means nothing definite was learned; never read it as failed.
SiteMailCheckResult = Literal["passed", "failed", "unknown"]


class SiteMailSender(TypedDict):
    """A public IP address that sends the domain's mail, and the name its reverse DNS should give."""

    address: str
    name: str


class SiteMailSendersRequest(TypedDict):
    """Replaces the addresses a domain sends mail from; an empty list removes them all."""

    senders: list[SiteMailSender]


class MailCheck(TypedDict):
    """One check's result; ``detail`` is what was found, for a person to read.

    ``lastResult`` and ``since`` are its last definite result and when that began.
    """

    kind: SiteMailCheckKind
    result: SiteMailCheckResult
    detail: str
    lastResult: NotRequired[Literal["passed", "failed"]]
    since: NotRequired[str]


class SiteMailSubject(TypedDict):
    """A mail server the MX records name, or an address the domain sends from, which has ``address``."""

    host: str
    address: NotRequired[str]
    checks: list[MailCheck]


class SiteMailSnapshot(TypedDict):
    checkedAt: str
    subjects: list[SiteMailSubject]


class SiteMailCheck(TypedDict):
    """A domain's mail check; ``snapshot`` is absent until the first check completes."""

    domainUuid: str
    state: SiteDNSCheckState
    senders: list[SiteMailSender]
    snapshot: NotRequired[SiteMailSnapshot]

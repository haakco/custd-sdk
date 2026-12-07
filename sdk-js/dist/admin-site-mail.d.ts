import type { SiteDNSCheckState } from "./admin-site-domains.js";
/** A public IP address that sends mail for the domain, and the host name its reverse DNS should give. */
export type SiteMailSender = {
    address: string;
    name: string;
};
/** Replaces the addresses a domain sends mail from; an empty list removes them all. */
export type SiteMailSendersRequest = {
    senders: readonly SiteMailSender[];
};
/**
 * For a mail server: address is its name having an address of its own, not an alias; encryption is
 * it offering encryption with a certificate for its name. For a sending address: reverse-dns gives
 * its name, forward-dns gives the address back, and blocklist-* is it not being on that list.
 */
export type SiteMailCheckKind = "address" | "encryption" | "reverse-dns" | "forward-dns" | "blocklist-nordspam" | "blocklist-psbl";
/** unknown means nothing definite was learned; never read it as failed. */
export type SiteMailCheckResult = "passed" | "failed" | "unknown";
/** One check's result. lastResult and since are its last definite result and when that began. */
export type MailCheck = {
    kind: SiteMailCheckKind;
    result: SiteMailCheckResult;
    /** What was found, for a person to read. */
    detail: string;
    lastResult?: Exclude<SiteMailCheckResult, "unknown">;
    since?: string;
};
/** A mail server the domain's MX records name, or an address it sends from. */
export type SiteMailSubject = {
    host: string;
    /** Set for a sending address; absent for a mail server. */
    address?: string;
    checks: MailCheck[];
};
export type SiteMailSnapshot = {
    checkedAt: string;
    subjects: SiteMailSubject[];
};
/** A domain's sending addresses and mail check. snapshot is absent until the first check completes. */
export type SiteMailCheck = {
    domainUuid: string;
    state: SiteDNSCheckState;
    senders: SiteMailSender[];
    snapshot?: SiteMailSnapshot;
};

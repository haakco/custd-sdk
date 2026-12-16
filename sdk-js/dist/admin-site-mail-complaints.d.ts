/** Mailbox provider or feedback loop source for a complaint summary report. */
export type MailComplaintProvider = "yahoo" | "microsoft_jmrp" | "other";
/**
 * One summary mail complaint report for a domain.
 * Raw messages, subjects, bodies, and recipient addresses are never accepted or kept.
 */
export type SiteMailComplaintRequest = {
    /** Identifies the complaint report. Sending the same report again changes nothing. */
    reportKey: string;
    provider: MailComplaintProvider;
    /** Number of complaint incidents represented by this report (1..1000000). */
    incidents: number;
    /** Optional list of up to 20 normalized sending domains named in the report. */
    reportedDomains?: readonly string[];
    /** Optional RFC 3339 timestamp reported by the provider. */
    reportedAt?: string;
};
/** Mail complaint totals for one UTC day, as YYYY-MM-DD. */
export type SiteMailComplaintDay = {
    date: string;
    reports: number;
    incidents: number;
};
/** One kept mail complaint summary record. */
export type SiteMailComplaintRecord = {
    reportKey: string;
    provider: MailComplaintProvider;
    incidents: number;
    reportedDomains: string[];
    reportedAt?: string;
    receivedAt: string;
};
/** Kept mail complaint summary for a domain over the last 90 days. */
export type SiteMailComplaints = {
    domainUuid: string;
    /** Absent until the first complaint report. */
    lastReceivedAt?: string;
    /** Total incidents kept within the 90-day window. */
    totalIncidents: number;
    /** Newest first, for up to 90 days. */
    days: SiteMailComplaintDay[];
    /** Most recent complaint reports within the 90-day window. */
    recent: SiteMailComplaintRecord[];
};

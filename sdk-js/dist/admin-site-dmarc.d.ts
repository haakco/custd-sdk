/** What a receiver did with messages. */
export type DMARCDisposition = "none" | "quarantine" | "reject";
/** One server a receiver saw sending as the domain. */
export type DMARCSource = {
    /** Its IP address. */
    address: string;
    messages: number;
    disposition: DMARCDisposition;
    dkimAligned: boolean;
    spfAligned: boolean;
};
/** One aggregate report a receiver sent about a domain. */
export type SiteDMARCReportRequest = {
    /** Identifies the report; sending the same one again changes nothing. */
    reportKey: string;
    /** Must be the domain the report is added to. */
    policyDomain: string;
    reporter: string;
    periodStart: string;
    periodEnd: string;
    sources: readonly DMARCSource[];
};
/** Message counts. One passed when DKIM or SPF aligned. */
export type DMARCTotals = {
    messages: number;
    passed: number;
    quarantined: number;
    rejected: number;
};
/** The reports for one UTC day, as YYYY-MM-DD. */
export type DMARCDay = DMARCTotals & {
    date: string;
    reports: number;
};
/** One sending address across the kept reports. */
export type DMARCSourceTotals = DMARCTotals & {
    address: string;
};
/**
 * What receivers reported about mail sent as a domain. A day without a report is absent from days:
 * no data is not a pass.
 */
export type SiteDMARCReports = {
    domainUuid: string;
    /** Absent until the first report. */
    lastReceivedAt?: string;
    days: DMARCDay[];
    sources: DMARCSourceTotals[];
};

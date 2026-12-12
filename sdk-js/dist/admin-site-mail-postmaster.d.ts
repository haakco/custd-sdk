/** Status of a single daily Google Postmaster Tools reading. */
export type SitePostmasterReadingStatus = "ok" | "no_data";
/** Overall Google Postmaster Tools summary status for a domain. */
export type SitePostmasterStatus = SitePostmasterReadingStatus | "stale" | "not_enrolled";
/** One daily Google Postmaster Tools spam-rate reading. */
export type SitePostmasterReadingRequest = {
    /** UTC date of the Postmaster metric in YYYY-MM-DD format. */
    metricDate: string;
    /** ok when Google returned a spam rate, or no_data when volume was too low. */
    status: SitePostmasterReadingStatus;
    /** User-reported spam rate between 0 and 1; required when status is ok. */
    spamRate?: number;
    /** RFC 3339 timestamp of when Google Postmaster Tools was polled. */
    polledAt: string;
};
/** One UTC day's Google Postmaster Tools reading. */
export type SitePostmasterDay = {
    date: string;
    status: SitePostmasterReadingStatus;
    spamRate?: number;
    polledAt: string;
};
/** Kept Google Postmaster Tools summary for a domain. */
export type SitePostmasterSummary = {
    domainUuid: string;
    status: SitePostmasterStatus;
    stale: boolean;
    /** Absent until the first Postmaster poll. */
    lastPolledAt?: string;
    latestMetricDate?: string;
    latestSpamRate?: number;
    /** Newest first, for up to 14 days. */
    days: SitePostmasterDay[];
};

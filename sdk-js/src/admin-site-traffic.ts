import type { SiteTrafficCount, SiteTrafficCoverage, SiteTrafficCrawler } from "./admin-site-domain-calls.js";
// A domain's traffic and AI visibility read from its web server access logs,
// and the platform operator's replay of one access-log hour.
// SiteDomainAdminClient sends them. A count Custd did not read is absent, never 0.

/** A 400 on replayAccessLogHour: hourStart must start a finished UTC hour within the last 28 days. */
export const ACCESS_LOG_HOUR_INVALID_CODE = "access_log_hour_invalid";

/** The key that collects the rows beyond each day's top rows. */
export const TRAFFIC_OTHER_KEY = "(other)";

/** How much of one day was read. */
export const SiteTrafficDayCoverage = {
  Complete: "complete",
  Partial: "partial",
  Missing: "missing",
} as const;

export type SiteTrafficDayCoverage = (typeof SiteTrafficDayCoverage)[keyof typeof SiteTrafficDayCoverage];

/** The kind of site that referred a request. */
export const SiteReferrerClass = {
  Search: "search",
  AI: "ai",
  Social: "social",
  Other: "other",
} as const;

export type SiteReferrerClass = (typeof SiteReferrerClass)[keyof typeof SiteReferrerClass];

/** p50Ms, p95Ms, and p99Ms are absent without a request. */
export type SiteTrafficTotals = {
  requests: number;
  bytes: number;
  notFound: number;
  p50Ms?: number;
  p95Ms?: number;
  p99Ms?: number;
};

/** One UTC day; requests, bytes and notFound are absent when nothing of the day was read. */
export type SiteTrafficDay = {
  date: string;
  /** A SiteTrafficDayCoverage value. */
  coverage: SiteTrafficDayCoverage;
  hoursRead: number;
  hoursPartial: number;
  hoursFailed: number;
  hoursMissing: number;
  requests?: number;
  bytes?: number;
  notFound?: number;
};

export type SiteTrafficSlowPathDay = {
  date: string;
  requests: number;
  p50Ms: number;
  p95Ms: number;
  p99Ms: number;
  maxMs: number;
};

export type SiteTrafficSlowPath = {
  method?: string;
  path: string;
  requests: number;
  p50Ms?: number;
  p95Ms: number;
  p99Ms?: number;
  maxMs: number;
  peakAt?: string;
  peakP95Ms?: number;
  days?: SiteTrafficSlowPathDay[];
};

export type SiteTrafficReferrerClass = {
  /** A SiteReferrerClass value. */
  class: SiteReferrerClass;
  requests: number;
};

export type SiteTrafficReferrer = {
  /** A SiteReferrerClass value. */
  class: SiteReferrerClass;
  domain: string;
  requests: number;
};

/** totals is absent when no hour of the range was read. */
export type SiteTraffic = {
  domainUuid: string;
  from: string;
  to: string;
  generatedAt: string;
  coverage: SiteTrafficCoverage;
  totals?: SiteTrafficTotals;
  /** Every day of the range, oldest first. */
  days: SiteTrafficDay[];
  statusClasses: SiteTrafficCount[];
  notFoundPaths: SiteTrafficCount[];
  slowPaths: SiteTrafficSlowPath[];
  countries: SiteTrafficCount[];
  referrerClasses: SiteTrafficReferrerClass[];
  referrers: SiteTrafficReferrer[];
  crawlers: SiteTrafficCrawler[];
};

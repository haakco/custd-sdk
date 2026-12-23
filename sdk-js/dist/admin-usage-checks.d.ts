import type { UsageQuery, UsageReport } from "./admin-usage.js";
/** The row cap the service applies when a request omits a limit. */
export declare const USAGE_DEFAULT_LIMIT = 500;
/** The most rows the usage endpoint returns in one request. */
export declare const USAGE_MAX_LIMIT = 5000;
export declare function assertUsageReport(value: unknown): UsageReport;
/** Refuses a window or limit the service would refuse. */
export declare function usageQueryParams<T extends Pick<UsageQuery, "start" | "end" | "limit">>(query: T): T;

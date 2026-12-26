import { type ApiRequester, type RequestOptions } from "./request.js";
import type { SiteAIUsagePeriod, SiteAIUsageRow } from "./shared-types.js";
/** Site ai platform usage. */
export type SiteAIPlatformUsage = {
    samplingMonthlyCapUsdMicros: number;
    period: SiteAIUsagePeriod;
    from: string;
    until: string;
    rows: SiteAIUsageRow[];
};
/** Site insights backlog. */
export type SiteInsightsBacklog = {
    name: string;
    count: number;
    meaning: string;
};
/** Site insights task list. */
export type SiteInsightsTaskList = {
    generatedAt: string;
    tasks: SiteInsightsTaskStatus[];
};
/** Site insights task status. */
export type SiteInsightsTaskStatus = {
    taskName: string;
    /** False when this deployment's scheduler never registered the task. */
    registered: boolean;
    enabled: boolean;
    backlog: SiteInsightsBacklog[];
    lastFailure?: string;
    /** Start of the newest failed run among the recent runs. */
    lastFailureAt?: string;
    lastRunAt?: string;
    lastRunStatus?: string;
    nextRunAt?: string;
};
/** Site Insights across the platform: background tasks and AI use. */
export declare class SiteInsightsAdminClient {
    private readonly request;
    constructor(request: ApiRequester);
    /**
     * Read platform-wide Site Insights AI usage for a UTC period.
     * @param period UTC day or current or previous UTC month. Default month.
     */
    getAIUsage(period?: SiteAIUsagePeriod, options?: RequestOptions): Promise<SiteAIPlatformUsage>;
    /** List the Site Insights scheduler tasks with their state and backlog. */
    listTasks(options?: RequestOptions): Promise<SiteInsightsTaskList>;
}

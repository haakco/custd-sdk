import { type ApiRequester, type RequestOptions } from "./request.js";
import type { SiteAIUsagePeriod, SiteAIUsageRow } from "./shared-types.js";
/** Platform region. */
export type PlatformRegion = {
    /** Region code, for example uk-lhr. */
    region: string;
    /** The country, for example United Kingdom. */
    name: string;
    /** Whether Custd checks websites from here. A new place starts off. */
    enabled: boolean;
    /** Whether each check from here costs money. */
    metered: boolean;
    /** The probe's own state. Paused means a spending cap. */
    status: PlatformRegionStatus;
    enabledAt?: string;
    lastAnsweredAt?: string;
    lastFailure?: string;
};
/** Platform region list. */
export type PlatformRegionList = {
    regions: PlatformRegion[];
};
/** Platform region request. */
export type PlatformRegionRequest = {
    /** True checks websites from here; false stops every call to it. */
    enabled: boolean;
};
/** The probe's own state. Paused means a spending cap. */
export type PlatformRegionStatus = "off" | "ready" | "unavailable" | "paused";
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
/** Site Insights across the platform: background tasks, AI use and check locations. */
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
    /** List the countries Custd can check websites from. */
    listCheckLocations(options?: RequestOptions): Promise<PlatformRegionList>;
    /**
     * Turn checks from one country on or off for every website.
     * @param region Region code from the check locations list.
     */
    setCheckLocation(region: string, body: PlatformRegionRequest, options?: RequestOptions): Promise<PlatformRegion>;
}

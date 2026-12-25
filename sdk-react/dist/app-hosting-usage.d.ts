import type { AppHostingClient, AppHostingEnvironment, ResourceUsageLive, ResourceUsageRange, ResourceUsageReport, ResourceUsageSpeed } from "@haakco/custd-sdk";
import { type UseQueryResult } from "@tanstack/react-query";
/** Query keys of the app usage reads, so an app can invalidate them, for example after a deploy. */
export declare const appHostingUsageQueryKeys: {
    report: (env: AppHostingEnvironment, range?: ResourceUsageRange) => readonly ["custd", "app-hosting-usage", "report", string, string, "" | ResourceUsageRange];
    live: (env: AppHostingEnvironment, speed?: ResourceUsageSpeed) => readonly ["custd", "app-hosting-usage", "live", string, string, "" | ResourceUsageSpeed];
};
/** What a hosted app used over a window ending now, by default the last 24 hours. */
export declare function useAppHostingUsage(client: AppHostingClient, env: AppHostingEnvironment, range?: ResourceUsageRange): UseQueryResult<ResourceUsageReport, Error>;
/**
 * What a hosted app uses right now, read again each time a new sample is due. It pauses while the
 * page is hidden and stops when the component unmounts. A failed read sets `error`, keeps the last
 * reading in `data` and is tried again after one interval.
 */
export declare function useAppHostingUsageLive(client: AppHostingClient, env: AppHostingEnvironment, speed?: ResourceUsageSpeed): UseQueryResult<ResourceUsageLive, Error>;

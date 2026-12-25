import { useQuery } from "@tanstack/react-query";
import { liveUsageRefetchMs } from "./live-usage-refetch.js";
/** Query keys of the app usage reads, so an app can invalidate them, for example after a deploy. */
export const appHostingUsageQueryKeys = {
    report: (env, range) => ["custd", "app-hosting-usage", "report", env.companySlug, env.projectEnvironmentUuid, range ?? ""],
    live: (env, speed) => ["custd", "app-hosting-usage", "live", env.companySlug, env.projectEnvironmentUuid, speed ?? ""],
};
/** What a hosted app used over a window ending now, by default the last 24 hours. */
export function useAppHostingUsage(client, env, range) {
    return useQuery({
        queryKey: appHostingUsageQueryKeys.report(env, range),
        queryFn: ({ signal }) => client.usage(env, range, { signal }),
    });
}
/**
 * What a hosted app uses right now, read again each time a new sample is due. It pauses while the
 * page is hidden and stops when the component unmounts. A failed read sets `error`, keeps the last
 * reading in `data` and is tried again after one interval.
 */
export function useAppHostingUsageLive(client, env, speed) {
    return useQuery({
        queryKey: appHostingUsageQueryKeys.live(env, speed),
        queryFn: ({ signal }) => client.usageLive(env, speed, { signal }),
        refetchInterval: ({ state }) => liveUsageRefetchMs(state.data, state),
    });
}

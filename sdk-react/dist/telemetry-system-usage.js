import { useQuery } from "@tanstack/react-query";
import { liveUsageRefetchMs } from "./live-usage-refetch.js";
/** Query keys of the usage reads of a client's own systems. */
export const telemetrySystemUsageQueryKeys = {
    report: (systemId, range) => ["custd", "telemetry-system-usage", "report", systemId, range ?? ""],
    live: (systemId, speed) => ["custd", "telemetry-system-usage", "live", systemId, speed ?? ""],
};
/** What one of a client's own systems used over a window ending now, by default the last 24 hours. */
export function useTelemetrySystemUsage(client, systemId, range) {
    return useQuery({
        queryKey: telemetrySystemUsageQueryKeys.report(systemId, range),
        queryFn: ({ signal }) => client.getTelemetrySystemUsage(systemId, range, { signal }),
    });
}
/** What one of a client's own systems uses right now. It reads again as `useAppHostingUsageLive` does. */
export function useTelemetrySystemLive(client, systemId, speed) {
    return useQuery({
        queryKey: telemetrySystemUsageQueryKeys.live(systemId, speed),
        queryFn: ({ signal }) => client.getTelemetrySystemLive(systemId, speed, { signal }),
        refetchInterval: ({ state }) => liveUsageRefetchMs(state.data?.usage, state),
    });
}

import type {
  AnalyticsEventClient,
  ResourceUsageRange,
  ResourceUsageSpeed,
  TelemetrySystemLive,
  TelemetrySystemUsage,
} from "@haakco/custd-sdk";
import { type UseQueryResult, useQuery } from "@tanstack/react-query";
import { liveUsageRefetchMs } from "./live-usage-refetch.js";

/** Query keys of the usage reads of a client's own systems. */
export const telemetrySystemUsageQueryKeys = {
  report: (systemId: string, range?: ResourceUsageRange) =>
    ["custd", "telemetry-system-usage", "report", systemId, range ?? ""] as const,
  live: (systemId: string, speed?: ResourceUsageSpeed) =>
    ["custd", "telemetry-system-usage", "live", systemId, speed ?? ""] as const,
};

/** What one of a client's own systems used over a window ending now, by default the last 24 hours. */
export function useTelemetrySystemUsage(
  client: AnalyticsEventClient,
  systemId: string,
  range?: ResourceUsageRange,
): UseQueryResult<TelemetrySystemUsage, Error> {
  return useQuery({
    queryKey: telemetrySystemUsageQueryKeys.report(systemId, range),
    queryFn: ({ signal }) => client.getTelemetrySystemUsage(systemId, range, { signal }),
  });
}

/** What one of a client's own systems uses right now. It reads again as `useAppHostingUsageLive` does. */
export function useTelemetrySystemLive(
  client: AnalyticsEventClient,
  systemId: string,
  speed?: ResourceUsageSpeed,
): UseQueryResult<TelemetrySystemLive, Error> {
  return useQuery({
    queryKey: telemetrySystemUsageQueryKeys.live(systemId, speed),
    queryFn: ({ signal }) => client.getTelemetrySystemLive(systemId, speed, { signal }),
    refetchInterval: ({ state }) => liveUsageRefetchMs(state.data?.usage, state),
  });
}

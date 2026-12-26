import type {
  AnalyticsEventClient,
  TelemetryRuntimeHealthLookup,
  TelemetryRuntimeHealthResponse,
} from "@haakco/custd-sdk";
import { type UseQueryResult, useQuery } from "@tanstack/react-query";

/** Query key of the health of the routes in one lookup. */
export const telemetryRuntimeHealthQueryKey = (lookup: TelemetryRuntimeHealthLookup) =>
  ["custd", "telemetry-runtime-health", lookup] as const;

/** How up to ten routes run, and how much of that Custd knows. A rate it cannot know is absent, never zero. */
export function useTelemetryRuntimeHealth(
  client: AnalyticsEventClient,
  lookup: TelemetryRuntimeHealthLookup,
): UseQueryResult<TelemetryRuntimeHealthResponse, Error> {
  return useQuery({
    queryKey: telemetryRuntimeHealthQueryKey(lookup),
    queryFn: ({ signal }) => client.getTelemetryRuntimeHealth(lookup, { signal }),
  });
}

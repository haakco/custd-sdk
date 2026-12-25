import { useQuery } from "@tanstack/react-query";
/** Query key of the health of the routes in one lookup. */
export const telemetryRuntimeHealthQueryKey = (lookup) => ["custd", "telemetry-runtime-health", lookup];
/** How up to ten routes run, and how much of that Custd knows. A rate it cannot know is absent, never zero. */
export function useTelemetryRuntimeHealth(client, lookup) {
    return useQuery({
        queryKey: telemetryRuntimeHealthQueryKey(lookup),
        queryFn: ({ signal }) => client.getTelemetryRuntimeHealth(lookup, { signal }),
    });
}

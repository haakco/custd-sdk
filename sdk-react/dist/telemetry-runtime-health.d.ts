import type { AnalyticsEventClient, TelemetryRuntimeHealthLookup, TelemetryRuntimeHealthResponse } from "@haakco/custd-sdk";
import { type UseQueryResult } from "@tanstack/react-query";
/** Query key of the health of the routes in one lookup. */
export declare const telemetryRuntimeHealthQueryKey: (lookup: TelemetryRuntimeHealthLookup) => readonly ["custd", "telemetry-runtime-health", TelemetryRuntimeHealthLookup];
/** How up to ten routes run, and how much of that Custd knows. A rate it cannot know is absent, never zero. */
export declare function useTelemetryRuntimeHealth(client: AnalyticsEventClient, lookup: TelemetryRuntimeHealthLookup): UseQueryResult<TelemetryRuntimeHealthResponse, Error>;

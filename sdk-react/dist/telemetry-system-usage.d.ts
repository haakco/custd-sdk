import type { AnalyticsEventClient, ResourceUsageRange, ResourceUsageSpeed, TelemetrySystemLive, TelemetrySystemUsage } from "@haakco/custd-sdk";
import { type UseQueryResult } from "@tanstack/react-query";
/** Query keys of the usage reads of a client's own systems. */
export declare const telemetrySystemUsageQueryKeys: {
    report: (systemId: string, range?: ResourceUsageRange) => readonly ["custd", "telemetry-system-usage", "report", string, "" | ResourceUsageRange];
    live: (systemId: string, speed?: ResourceUsageSpeed) => readonly ["custd", "telemetry-system-usage", "live", string, "" | ResourceUsageSpeed];
};
/** What one of a client's own systems used over a window ending now, by default the last 24 hours. */
export declare function useTelemetrySystemUsage(client: AnalyticsEventClient, systemId: string, range?: ResourceUsageRange): UseQueryResult<TelemetrySystemUsage, Error>;
/** What one of a client's own systems uses right now. It reads again as `useAppHostingUsageLive` does. */
export declare function useTelemetrySystemLive(client: AnalyticsEventClient, systemId: string, speed?: ResourceUsageSpeed): UseQueryResult<TelemetrySystemLive, Error>;

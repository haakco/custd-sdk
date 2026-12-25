import type { ResourceUsageLive } from "@haakco/custd-sdk";
/** When to read live usage again: when the next sample is due, or one interval after a failed read. */
export declare function liveUsageRefetchMs(live: ResourceUsageLive | undefined, { dataUpdatedAt, status }: {
    dataUpdatedAt: number;
    status: string;
}): number;

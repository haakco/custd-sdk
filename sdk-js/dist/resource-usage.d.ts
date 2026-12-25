import type { ResourceUsageLive } from "./app-hosting.js";
export type WatchResourceUsageOptions = {
    /** Ends the watch, also while it waits or reads. */
    signal?: AbortSignal;
    /** Receives a failed read; the watch then goes on after one interval. Without it, a failed read throws. */
    onError?: (error: unknown) => void;
};
/**
 * Milliseconds until live usage has a new sample: until `nextSampleAt`, or one interval when that
 * time has passed or is further away than an interval, as when clocks disagree. At least 500 ms.
 */
export declare function resourceUsageDelayMs(live: Pick<ResourceUsageLive, "nextSampleAt" | "intervalSeconds">, now?: number): number;
/** The time between two samples in milliseconds, never less than five seconds. */
export declare function resourceUsageIntervalMs(live: Pick<ResourceUsageLive, "intervalSeconds">): number;
/**
 * Reads live usage now and again each time a new sample is due, until `signal` aborts or the loop
 * is left:
 *
 * ```ts
 * const read = (signal?: AbortSignal) => client.appHosting.usageLive(env, "standard", { signal });
 * for await (const live of watchResourceUsage(read, { signal })) show(live);
 * ```
 */
export declare function watchResourceUsage(read: (signal?: AbortSignal) => Promise<ResourceUsageLive>, { signal, onError }?: WatchResourceUsageOptions): AsyncGenerator<ResourceUsageLive, void, undefined>;

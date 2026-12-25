import type { TelemetrySystemLive } from "./analytics-events.js";
import type { ResourceUsageLive } from "./shared-types.js";

/** Keeps an answer without a usable interval from becoming a tight loop. */
const MIN_INTERVAL_MS = 5_000;
/** The wait after a read that failed before any reading arrived. */
const FIRST_INTERVAL_MS = 15_000;
/** Gives a sample time to arrive before it is asked for. */
const SETTLE_MS = 500;

/** A live reading of a hosted app, or of one of a client's own systems. */
export type ResourceUsageReading = ResourceUsageLive | TelemetrySystemLive;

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
export function resourceUsageDelayMs(
  live: Pick<ResourceUsageLive, "nextSampleAt" | "intervalSeconds">,
  now: number = Date.now(),
): number {
  const interval = resourceUsageIntervalMs(live);
  const wait = Date.parse(live.nextSampleAt) - now;
  return wait > 0 && wait <= interval ? wait + SETTLE_MS : interval;
}

/** The time between two samples in milliseconds, never less than five seconds. */
export function resourceUsageIntervalMs(live: Pick<ResourceUsageLive, "intervalSeconds">): number {
  return Math.max((live.intervalSeconds || 0) * 1_000, MIN_INTERVAL_MS);
}

/**
 * Reads live usage now and again each time a new sample is due, until `signal` aborts or the loop
 * is left:
 *
 * ```ts
 * const read = (signal?: AbortSignal) => client.appHosting.usageLive(env, "standard", { signal });
 * for await (const live of watchResourceUsage(read, { signal })) show(live);
 * ```
 *
 * To watch one of a client's own systems, read `client.analytics.getTelemetrySystemLive` instead.
 */
export async function* watchResourceUsage<T extends ResourceUsageReading>(
  read: (signal?: AbortSignal) => Promise<T>,
  { signal, onError }: WatchResourceUsageOptions = {},
): AsyncGenerator<T, void, undefined> {
  let interval = FIRST_INTERVAL_MS;
  while (!signal?.aborted) {
    let delay = interval;
    let reading: T | undefined;
    try {
      reading = await read(signal);
      const live: ResourceUsageLive = "usage" in reading ? reading.usage : reading;
      interval = resourceUsageIntervalMs(live);
      delay = resourceUsageDelayMs(live);
    } catch (error) {
      if (signal?.aborted) return;
      if (!onError) throw error;
      onError(error);
    }
    if (reading) yield reading;
    await pause(delay, signal);
  }
}

/** Waits, or returns early when the signal aborts. */
function pause(ms: number, signal?: AbortSignal): Promise<void> {
  if (signal?.aborted) return Promise.resolve();
  return new Promise((resolve) => {
    const done = () => {
      clearTimeout(timer);
      signal?.removeEventListener("abort", done);
      resolve();
    };
    const timer = setTimeout(done, ms);
    signal?.addEventListener("abort", done);
  });
}

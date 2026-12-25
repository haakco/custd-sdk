import type { ResourceUsageLive } from "@haakco/custd-sdk";
import { resourceUsageDelayMs, resourceUsageIntervalMs } from "@haakco/custd-sdk/browser";

/** The interval of the standard speed, used until a reading names its own. */
const FIRST_INTERVAL_SECONDS = 15;

/** When to read live usage again: when the next sample is due, or one interval after a failed read. */
export function liveUsageRefetchMs(
  live: ResourceUsageLive | undefined,
  { dataUpdatedAt, status }: { dataUpdatedAt: number; status: string },
): number {
  return live && status === "success"
    ? resourceUsageDelayMs(live, dataUpdatedAt)
    : resourceUsageIntervalMs(live ?? { intervalSeconds: FIRST_INTERVAL_SECONDS });
}

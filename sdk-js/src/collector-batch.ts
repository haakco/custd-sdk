// How the collector answers a batch, shared by the browser tracker and the phone tracker.

import type { EventEnvelope } from "./event-envelope.js";
import { RetryableError } from "./event-queue.js";

export const retryableCollectorStatuses = new Set([408, 429, 500, 502, 503, 504]);

/** The per-item answer of `POST /api/v1/collect/events/batch`. */
export type CollectorBatchResult = {
  success: boolean;
  status: number;
};

export type CollectorBatchOutcome = {
  /** Events the collector permanently rejected; retrying them cannot succeed. */
  rejected: EventEnvelope[];
  /** Events that failed with a retryable status; the queue keeps them. */
  retryable: EventEnvelope[];
  retryableStatus?: number;
};

export async function readCollectorBatchResults(
  response: Response,
  expectedCount: number,
): Promise<CollectorBatchResult[]> {
  let body: unknown;
  try {
    body = await response.json();
  } catch {
    throw new MalformedCollectorResponseError();
  }
  const results = typeof body === "object" && body !== null ? (body as { results?: unknown }).results : undefined;
  if (!Array.isArray(results) || results.length !== expectedCount) {
    throw new MalformedCollectorResponseError();
  }
  return results.map((item: unknown) => {
    const result = typeof item === "object" && item !== null ? (item as { success?: unknown; status?: unknown }) : {};
    if (typeof result.success !== "boolean" || typeof result.status !== "number") {
      throw new MalformedCollectorResponseError();
    }
    return { success: result.success, status: result.status };
  });
}

export function classifyBatchResults(events: EventEnvelope[], results: CollectorBatchResult[]): CollectorBatchOutcome {
  const outcome: CollectorBatchOutcome = { rejected: [], retryable: [] };
  results.forEach((result, index) => {
    if (result.success) {
      return;
    }
    if (retryableCollectorStatuses.has(result.status)) {
      outcome.retryable.push(events[index]);
      outcome.retryableStatus ??= result.status;
      return;
    }
    outcome.rejected.push(events[index]);
  });
  return outcome;
}

/** A 2xx answer whose body does not match the collector batch contract. */
export class MalformedCollectorResponseError extends RetryableError {
  constructor() {
    super("custd: collector response did not match the batch contract");
  }
}

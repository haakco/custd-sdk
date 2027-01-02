// How the collector answers a batch, shared by the browser tracker and the phone tracker.
import { RetryableError } from "./event-queue.js";
export const retryableCollectorStatuses = new Set([408, 429, 500, 502, 503, 504]);
export async function readCollectorBatchResults(response, expectedCount) {
    let body;
    try {
        body = await response.json();
    }
    catch {
        throw new MalformedCollectorResponseError();
    }
    const results = typeof body === "object" && body !== null ? body.results : undefined;
    if (!Array.isArray(results) || results.length !== expectedCount) {
        throw new MalformedCollectorResponseError();
    }
    return results.map((item) => {
        const result = typeof item === "object" && item !== null ? item : {};
        if (typeof result.success !== "boolean" || typeof result.status !== "number") {
            throw new MalformedCollectorResponseError();
        }
        return { success: result.success, status: result.status };
    });
}
export function classifyBatchResults(events, results) {
    const outcome = { rejected: [], retryable: [] };
    results.forEach((result, index) => {
        if (result.success) {
            return;
        }
        if (retryableCollectorStatuses.has(result.status)) {
            outcome.retryable.push(events[index]);
            outcome.retryableStatus ?? (outcome.retryableStatus = result.status);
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

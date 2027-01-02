import type { EventEnvelope } from "./event-envelope.js";
import { RetryableError } from "./event-queue.js";
export declare const retryableCollectorStatuses: Set<number>;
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
export declare function readCollectorBatchResults(response: Response, expectedCount: number): Promise<CollectorBatchResult[]>;
export declare function classifyBatchResults(events: EventEnvelope[], results: CollectorBatchResult[]): CollectorBatchOutcome;
/** A 2xx answer whose body does not match the collector batch contract. */
export declare class MalformedCollectorResponseError extends RetryableError {
    constructor();
}

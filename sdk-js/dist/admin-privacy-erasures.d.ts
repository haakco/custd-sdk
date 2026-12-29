import { PrivacyErasureCalls, type PrivacyErasureCreateRequest } from "./admin-privacy-erasure-calls.js";
import type { ApiRequester, RequestOptions } from "./request.js";
import type { PrivacyErasure } from "./shared-types.js";
export type PrivacyErasureWaitOptions = RequestOptions & {
    maxPolls?: number;
    pollIntervalMs?: number;
    onProgress?: (request: PrivacyErasure) => void | Promise<void>;
};
export type PrivacyErasureRetryClassification = "retryable" | "non_retryable";
export declare class PrivacyErasureError extends Error {
    readonly code: string;
    readonly retryClassification: PrivacyErasureRetryClassification;
    readonly retryable: boolean;
    constructor(code: string, retryClassification: PrivacyErasureRetryClassification, message: string);
}
/**
 * PrivacyErasureClient owns per-tenant subject erasure requests. Erasures
 * are forward-only. This client owns bounded polling and the single supported
 * force-recovery attempt so product integrations do not recreate that workflow.
 */
export declare class PrivacyErasureClient extends PrivacyErasureCalls {
    constructor(request: ApiRequester);
    createAndWait(body: PrivacyErasureCreateRequest, options?: PrivacyErasureWaitOptions): Promise<PrivacyErasure>;
    waitForCompletion(companySlug: string, requestUuid: string, options?: PrivacyErasureWaitOptions & {
        initialRequest?: PrivacyErasure;
    }): Promise<PrivacyErasure>;
}

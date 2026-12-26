import { type ApiRequester, type RequestOptions } from "./request.js";
/** Privacy erasure create request. */
export type PrivacyErasureCreateRequest = {
    companySlug: string;
    selector: PrivacyErasureSelector;
    reason: string;
    /** Omitted means false. */
    forceNow?: boolean;
    redactionId?: string;
};
/** Privacy erasure force response. */
export type PrivacyErasureState = {
    request: PrivacyErasure | null;
    /** retry or cancel; empty when the force was accepted. */
    safe_next_action: string;
    /** Why the force did not run; empty when it was accepted. */
    safe_next_action_code: string;
};
/** Privacy erasure list response. */
export type PrivacyErasureListResponse = {
    requests: PrivacyErasure[];
};
/** Privacy erasure response. */
export type PrivacyErasure = {
    requestUuid: string;
    status: string;
    selectorType: string;
    selectorDisplay: string;
    matchedEventCount: number;
    redactedEventCount: number;
    affectedSegmentCount: number;
    archiveRecompactedAt?: string;
    createdAt?: string;
    failedRewriteCount?: number;
    forceRequestedAt?: string;
    latestFailureReason?: string;
    latestRecompactedAt?: string;
    oldestPendingRewriteAt?: string;
    pendingRewriteCount?: number;
    recompactedRewriteCount?: number;
    requestedBy?: string;
    rewriteCount?: number;
    rewritingRewriteCount?: number;
    rewrittenRewriteCount?: number;
    s3PropagationLagSeconds?: number;
    slaDeadlineAt?: string;
    slaState?: string;
    source?: string;
    updatedAt?: string;
};
/** Privacy erasure selector. */
export type PrivacyErasureSelector = {
    /** What value names. */
    type: PrivacyErasureSelectorType;
    /** The UUID to erase. For dataScope, the UUID of the data scope. */
    value?: string;
    /** For eventUuid only: several event UUIDs instead of one value. */
    values?: string[];
};
/** What value names. */
export type PrivacyErasureSelectorType = "eventUuid" | "userUuid" | "anonymousId" | "sessionId" | "dataScope";
/** Erasure requests. */
export declare class PrivacyErasureCalls {
    protected readonly request: ApiRequester;
    constructor(request: ApiRequester);
    /** Create privacy erasure request. */
    create(body: PrivacyErasureCreateRequest, options?: RequestOptions): Promise<PrivacyErasure>;
    /** List privacy erasure requests. */
    list(companySlug?: string, options?: RequestOptions): Promise<PrivacyErasureListResponse>;
    /**
     * Get privacy erasure request.
     * @param requestUuid Privacy erasure request UUID.
     */
    get(companySlug: string, requestUuid: string, options?: RequestOptions): Promise<PrivacyErasure>;
    /**
     * Force privacy erasure request.
     * @param requestUuid Privacy erasure request UUID.
     */
    force(companySlug: string, requestUuid: string, options?: RequestOptions): Promise<PrivacyErasureState>;
}

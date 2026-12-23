import { type ApiRequester, type RequestOptions } from "./request.js";
/** Claim. */
export type IngestClaim = {
    objectId: number;
    objectUuid: string;
    windowStart: string;
    eventCount: number;
    byteCount: number;
    processingState: string;
    claimAttempts: number;
    claimExpiresAt?: string;
    failedAt?: string;
    failureClass?: string;
    processedAt?: string;
};
/** List response. */
export type IngestClaimListResponse = {
    claims: IngestClaim[];
    truncated: boolean;
};
/** Terminal request. */
export type IngestClaimTerminalRequest = {
    failureClass: string;
};
/** Raw objects waiting to be processed. */
export declare class IngestClaimAdminClient {
    private readonly request;
    constructor(request: ApiRequester);
    /**
     * List accepted raw-landing claims.
     * @param tenantSlug Tenant slug.
     * @param limit Maximum claims to return (1-100). Defaults to 25.
     */
    list(tenantSlug: string, limit?: number, options?: RequestOptions): Promise<IngestClaimListResponse>;
    /**
     * Retry an accepted raw-landing claim.
     * @param tenantSlug Tenant slug.
     * @param objectUuid Accepted raw landing object UUID.
     */
    retry(tenantSlug: string, objectUuid: string, options?: RequestOptions): Promise<IngestClaim>;
    /**
     * Terminally classify an accepted raw-landing claim.
     * @param tenantSlug Tenant slug.
     * @param objectUuid Accepted raw landing object UUID.
     */
    markTerminal(tenantSlug: string, objectUuid: string, body: IngestClaimTerminalRequest, options?: RequestOptions): Promise<IngestClaim>;
}

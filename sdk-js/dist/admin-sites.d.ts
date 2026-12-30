import { type ApiRequester, type CompanyRequestOptions, type RequestOptions } from "./request.js";
import type { AdminSite, AdminSiteIngestTarget } from "./shared-types.js";
/** Site create request. */
export type AdminSiteCreate = {
    companySlug: string;
    name: string;
    environment: string;
    ingestTarget: AdminSiteIngestTarget;
    allowedEnvironments?: string[];
    allowedOrigins?: string[];
    /** Defaults to cookieless. */
    identityMode?: AdminSiteCreateIdentityMode;
    rateLimitPerMinute?: number;
    retentionDays?: number;
};
/** Defaults to cookieless. */
export type AdminSiteCreateIdentityMode = "cookieless" | "extended";
/** Site create response. */
export type AdminSiteCreateResponse = {
    /** Secret: never log it. */
    writeKey: string;
    siteUuid: string;
    companySlug: string;
    name: string;
    identityMode: AdminSiteCreateResponseIdentityMode;
    environment: string;
    rateLimitPerMinute: number;
    retentionDays: number;
    enabled: boolean;
    captureErrorMessages: boolean;
    sendDefaultPii: boolean;
    managedByCustd: boolean;
    allowedOrigins: string[];
    allowedEnvironments: string[];
    ingestTarget?: AdminSiteIngestTarget;
    linkedAppEnvironmentId?: string;
    linkedAppName?: string;
    linkedEnvironmentName?: string;
};
/** Site create response identity mode. */
export type AdminSiteCreateResponseIdentityMode = "cookieless" | "extended";
/** Site list response. */
export type AdminSiteListResponse = {
    sites: AdminSite[];
};
/** Site update request. */
export type AdminSiteUpdate = {
    identityMode: AdminSiteUpdateIdentityMode;
    environment: string;
    /** Empty accepts every environment. */
    allowedEnvironments: string[];
    allowedOrigins?: string[];
    ingestTarget?: AdminSiteIngestTarget;
};
/** Site update request identity mode. */
export type AdminSiteUpdateIdentityMode = "cookieless" | "extended";
/** Site write key response. */
export type AdminSiteWriteKeyResponse = {
    /** Secret: never log it. */
    writeKey: string;
};
/** Trace key. */
export type TraceKey = {
    keyUuid: string;
    siteUuid: string;
    name: string;
    keyPrefix: string;
    enabled: boolean;
    createdAt: string;
    updatedAt: string;
    /** What the key may send. */
    signals: TraceKeySignals[];
    expiresAt?: string;
    revokedAt?: string;
};
/** Trace key create request. */
export type TraceKeyCreateRequest = {
    /** Optional label, for example the server that uses the key. */
    name?: string;
    /** What the key may send. Default: traces only. */
    signals?: TraceKeyCreateRequestSignals[];
};
/** Trace key create request signals. */
export type TraceKeyCreateRequestSignals = "traces" | "metrics";
/** Trace key create response. */
export type TraceKeyCreateResponse = {
    key: TraceKey;
    /** Secret: never log it. */
    traceKey: string;
};
/** Trace key enabled request. */
export type TraceKeyEnabledRequest = {
    /** Omitted means false. */
    enabled?: boolean;
};
/** Trace key list response. */
export type TraceKeyListResponse = {
    keys: TraceKey[];
};
/** Trace key rotate request. */
export type TraceKeyRotateRequest = {
    /** Hours the old key still works (default 24, 0 is none). 0 to 168. */
    overlapHours?: number;
};
/** Trace key rotate response. */
export type TraceKeyRotateResponse = {
    key: TraceKey;
    /** Secret: never log it. */
    traceKey: string;
    previousKey: TraceKey;
};
/** Trace key signals. */
export type TraceKeySignals = "traces" | "metrics";
/** Analytics Sites and their write keys. */
export declare class AdminSiteNamespace {
    private readonly request;
    constructor(request: ApiRequester);
    /** Create a site. */
    create(body: AdminSiteCreate, options?: RequestOptions): Promise<AdminSiteCreateResponse>;
    /** List sites. */
    list(options?: CompanyRequestOptions): Promise<AdminSiteListResponse>;
    /**
     * Get a site.
     * @param siteUuid Site UUID.
     */
    get(siteUuid: string, options?: RequestOptions): Promise<AdminSite>;
    /**
     * Update site config.
     * @param siteUuid Site UUID.
     */
    update(siteUuid: string, body: AdminSiteUpdate, options?: RequestOptions): Promise<AdminSite>;
    /** Delete a site. */
    delete(siteUuid: string, options?: RequestOptions): Promise<void>;
    /**
     * Rotate site write key.
     * @param siteUuid Site UUID.
     */
    rotateWriteKey(siteUuid: string, options?: RequestOptions): Promise<AdminSiteWriteKeyResponse>;
    /**
     * Create a secret key that can only send traces, and metrics if you choose so, for a Site.
     * @param siteUuid Site UUID.
     */
    createTraceKey(siteUuid: string, body: TraceKeyCreateRequest, options?: CompanyRequestOptions): Promise<TraceKeyCreateResponse>;
    /**
     * List the trace keys of a Site.
     * @param siteUuid Site UUID.
     */
    listTraceKeys(siteUuid: string, options?: CompanyRequestOptions): Promise<TraceKeyListResponse>;
    /**
     * Revoke a trace key, which stops working within a minute.
     * @param siteUuid Site UUID.
     * @param keyUuid Trace key UUID.
     */
    revokeTraceKey(siteUuid: string, keyUuid: string, options?: CompanyRequestOptions): Promise<void>;
    /**
     * Enable or disable a trace key.
     * @param siteUuid Site UUID.
     * @param keyUuid Trace key UUID.
     */
    setTraceKeyEnabled(siteUuid: string, keyUuid: string, body: TraceKeyEnabledRequest, options?: CompanyRequestOptions): Promise<TraceKey>;
    /**
     * Replace a trace key, with an optional overlap period.
     * @param siteUuid Site UUID.
     * @param keyUuid Trace key UUID.
     */
    rotateTraceKey(siteUuid: string, keyUuid: string, body: TraceKeyRotateRequest, options?: CompanyRequestOptions): Promise<TraceKeyRotateResponse>;
}

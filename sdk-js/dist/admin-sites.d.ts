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
}

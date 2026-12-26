import { type ApiRequester, type RequestOptions } from "./request.js";
import type { DataSpaceEntitlementState, StorageLimit } from "./shared-types.js";
/** Data space entitlement update request. */
export type DataSpaceEntitlementUpdateRequest = {
    /** Omitted means false. */
    enabled?: boolean;
    /** Omitted means 0. */
    maxActiveDataSpaces?: number;
    /** Omitted means 0. */
    maxActiveProducersPerDataSpace?: number;
};
/** Login address. */
export type LoginAddress = {
    projectId: string;
    projectName: string;
    environmentId: string;
    environmentName: string;
    host: string;
    status: LoginAddressStatus;
};
/** Login address limit. */
export type LoginAddressLimit = {
    companySlug: string;
    /** How many login addresses the client may hold. At least 0. */
    limit: number;
    /** How many it holds. It can be above limit after a limit is lowered. At least 0. */
    used: number;
    /** Whether the limit is the default because none was set for the client. */
    isDefault: boolean;
    addresses: LoginAddress[];
};
/** Login address limit update request. */
export type LoginAddressLimitUpdateRequest = {
    /** 0 to 2147483647. */
    limit: number;
};
/** Login address status. */
export declare const LOGIN_ADDRESS_STATUSES: {
    readonly pending: "pending";
    readonly settingUp: "setting-up";
    readonly setupFailed: "setup-failed";
    readonly active: "active";
    readonly proofWithdrawn: "proof-withdrawn";
    readonly dnsRemoved: "dns-removed";
    readonly disabled: "disabled";
    readonly releasing: "releasing";
};
/** Login address status. */
export type LoginAddressStatus = (typeof LOGIN_ADDRESS_STATUSES)[keyof typeof LOGIN_ADDRESS_STATUSES];
/** Metric series limit. */
export type MetricSeriesLimit = {
    companySlug: string;
    /** 100 to 1000000. */
    limit: number;
};
/** Metric series limit update request. */
export type MetricSeriesLimitUpdateRequest = {
    /** 100 to 1000000. */
    limit: number;
};
/** Storage limit update request. */
export type StorageLimitUpdateRequest = {
    warnPercent: number;
    /** Omitted means false. */
    hardLimitEnabled?: boolean;
    /** Omitted means 0. */
    includedStorageBytes?: number;
    /** Omitted means 0. */
    purchasedStorageBytes?: number;
};
/** Tenant. */
export type AdminTenant = {
    companyId: number;
    companyUuid: string;
    slug: string;
    companyName: string;
    enabled: boolean;
    purpose: AdminTenantPurpose;
    autoCreateEnvironments: boolean;
    owners: string[];
    parentSlug?: string;
};
/** Tenant create request. */
export type AdminTenantCreate = {
    slug: string;
    companyName: string;
    ownerEmail?: string;
    purpose?: AdminTenantPurpose;
};
/** Tenant create request purpose. */
export type AdminTenantPurpose = "customer" | "generated_proof";
/** Tenant list response. */
export type AdminTenantListResponse = {
    tenants: AdminTenant[];
};
/** Companies: create, read, finalise and limit them. */
export declare class AdminTenantNamespace {
    private readonly request;
    constructor(request: ApiRequester);
    /** Create a tenant. */
    create(body: AdminTenantCreate, options?: RequestOptions): Promise<AdminTenant>;
    /** List tenants. */
    list(options?: RequestOptions): Promise<AdminTenantListResponse>;
    /**
     * Get a tenant.
     * @param slug Tenant slug.
     */
    get(slug: string, options?: RequestOptions): Promise<AdminTenant>;
    /**
     * Delete a tenant.
     * @param slug Tenant slug.
     */
    delete(slug: string, options?: RequestOptions): Promise<void>;
    /**
     * Get tenant data space entitlement.
     * @param slug Tenant slug.
     */
    getDataSpaceEntitlement(slug: string, options?: RequestOptions): Promise<DataSpaceEntitlementState>;
    /**
     * Update tenant data space entitlement.
     * @param slug Tenant slug.
     */
    updateDataSpaceEntitlement(slug: string, body: DataSpaceEntitlementUpdateRequest, options?: RequestOptions): Promise<DataSpaceEntitlementState>;
    /**
     * Finalize a cleaned tenant.
     * @param slug Tenant slug.
     * @param companyId Exact positive soft-deleted company ID. At least 1.
     */
    finalize(slug: string, companyId: number, options?: RequestOptions): Promise<void>;
    /**
     * Get a client's login address limit.
     * @param slug Client slug.
     */
    getLoginAddressLimit(slug: string, options?: RequestOptions): Promise<LoginAddressLimit>;
    /**
     * Set a client's login address limit.
     * @param slug Client slug.
     */
    updateLoginAddressLimit(slug: string, body: LoginAddressLimitUpdateRequest, options?: RequestOptions): Promise<LoginAddressLimit>;
    /**
     * Set how many metric series a client may have active.
     * @param slug Client slug.
     */
    updateMetricSeriesLimit(slug: string, body: MetricSeriesLimitUpdateRequest, options?: RequestOptions): Promise<MetricSeriesLimit>;
    /**
     * Update tenant storage limit.
     * @param slug Tenant slug.
     */
    updateStorageLimit(slug: string, body: StorageLimitUpdateRequest, options?: RequestOptions): Promise<StorageLimit>;
}

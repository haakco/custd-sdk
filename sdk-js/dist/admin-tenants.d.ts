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
     * Update tenant storage limit.
     * @param slug Tenant slug.
     */
    updateStorageLimit(slug: string, body: StorageLimitUpdateRequest, options?: RequestOptions): Promise<StorageLimit>;
}

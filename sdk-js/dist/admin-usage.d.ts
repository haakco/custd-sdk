import { type ApiRequester, type CompanyRequestOptions, type RequestOptions } from "./request.js";
import type { StorageLimit, StorageMeasurementState } from "./shared-types.js";
/** Response. */
export type UsageReport = {
    schemaVersion: string;
    start: string;
    end: string;
    rows: UsageRow[];
    totals: UsageTotal[];
    sourceWatermark: number;
    containsProvisional: boolean;
    containsIncomplete: boolean;
    companySlug?: string;
};
/** Row. */
export type UsageRow = {
    accountCompanySlug: string;
    dataSpaceCompanySlug: string;
    meterSlug: string;
    meterVersion: number;
    unit: string;
    windowStart: string;
    windowEnd: string;
    quantity: number;
    sourceWatermark: number;
    completenessState: UsageCompletenessState;
    correctionGeneration: number;
    calculationVersion: number;
};
/** Row completeness state. */
export type UsageCompletenessState = "provisional" | "final" | "corrected" | "incomplete";
/** Storage usage breakdown. */
export type StorageUsageBreakdown = {
    dbCoreLogicalBytes: number;
    dbRawInlineLogicalBytes: number;
    s3RawBytes: number;
    s3ParquetArchiveBytes: number;
    s3RawObjectCount: number;
    s3ParquetArchiveObjectCount: number;
    parquetArchiveAttribution: string;
};
/** Storage usage summary. */
export type StorageUsageSummary = {
    tenantCount: number;
    tenants: TenantStorageUsage[];
    retainedLogicalBytes: number;
    attributedStorageBytes: number;
    retainedEventCount: number;
    effectiveLimitBytes: number;
    percentUsed: number;
    remainingBytes: number;
    warning: boolean;
    warningState: string;
    /** Older of the retained and attributed measurements; 0001-01-01T00:00:00Z until both exist. */
    measuredAt: string;
    measurementState: StorageMeasurementState;
    breakdown?: StorageUsageBreakdown;
};
/** Tenant storage usage. */
export type TenantStorageUsage = {
    companySlug: string;
    companyName: string;
    limit: StorageLimit;
    retainedLogicalBytes: number;
    attributedStorageBytes: number;
    retainedEventCount: number;
    effectiveLimitBytes: number;
    percentUsed: number;
    remainingBytes: number;
    warning: boolean;
    warningState: string;
    /** Older of the retained and attributed measurements; 0001-01-01T00:00:00Z until both exist. */
    measuredAt: string;
    measurementState: StorageMeasurementState;
    breakdown?: StorageUsageBreakdown;
};
/** Total. */
export type UsageTotal = {
    accountCompanySlug: string;
    dataSpaceCompanySlug: string;
    meterSlug: string;
    unit: string;
    quantity: number;
};
/** What `listUsage` asks for. */
export type UsageAdminQuery = {
    /** Account or data-space slug for system-admin filtering. */
    companySlug?: string;
    /** Optional meter slug. */
    meterSlug?: string;
    /** Inclusive RFC3339 UTC window start. */
    start?: string;
    /** Exclusive RFC3339 UTC window end. */
    end?: string;
    /** Maximum 5,000 rows. */
    limit?: number;
};
/** What `get` asks for. */
export type UsageQuery = {
    /** Optional meter slug. */
    meterSlug?: string;
    /** Inclusive RFC3339 UTC window start. */
    start?: string;
    /** Exclusive RFC3339 UTC window end. */
    end?: string;
    /** Maximum 5,000 rows. */
    limit?: number;
};
/** Metered usage and stored data. */
export declare class UsageAdminClient {
    private readonly request;
    constructor(request: ApiRequester);
    /** List reconciled usage. */
    listUsage(query?: UsageAdminQuery, options?: RequestOptions): Promise<UsageReport>;
    /** Export reconciled usage. */
    exportUsage(query?: UsageAdminQuery, options?: RequestOptions): Promise<UsageReport>;
    /** Get current tenant usage. */
    get(query?: UsageQuery, options?: CompanyRequestOptions): Promise<UsageReport>;
    /** List tenant storage usage. */
    listStorageUsage(options?: CompanyRequestOptions): Promise<StorageUsageSummary>;
    /** Get current tenant storage usage. */
    getRetainedUsage(options?: RequestOptions): Promise<TenantStorageUsage>;
}

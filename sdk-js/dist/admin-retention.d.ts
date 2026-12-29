import { type ApiRequester, type RequestOptions } from "./request.js";
/** Retention policies envelope. */
export type RetentionPolicyListResponse = {
    policies: RetentionPolicy[];
};
/** Retention policy. */
export type RetentionPolicy = {
    id: number;
    scope: RetentionScope;
    /** 0 when keepUntilDeleted is true. */
    maxAgeSeconds: number;
    keepUntilDeleted: boolean;
    retentionClass: RetentionClass;
    precedence: number;
    legalHold: boolean;
    effectiveAt: string;
    lastAffectedCounts: Record<string, number>;
    auditId?: number;
    companyId?: number;
    expiresAt?: string;
    lastError?: string;
    lastResult?: string;
    legalHoldUntil?: string;
    nextRunAt?: string;
};
/** Retention policy retention class. */
export type RetentionClass = "raw" | "archive" | "materialized" | "cache" | "object" | "audit_event" | "audit_ip_address" | "audit_user_agent";
/** Retention policy scope. */
export type RetentionScope = "tenant" | "data_space" | "event_type" | "global";
/** Retention policy upsert request. */
export type RetentionPolicyUpsertRequest = {
    scope: RetentionScope;
    maxAgeSeconds: number;
    retentionClass: RetentionClass;
    effectiveAt?: string;
    expiresAt?: string;
    /** Omitted means false. */
    legalHold?: boolean;
    /** At most 128 characters. */
    legalHoldReference?: string;
    legalHoldUntil?: string;
    /** Omitted means 0. */
    precedence?: number;
};
/** Retention run preview. */
export type RetentionRunPreview = {
    perStore: RetentionStoreBreakdown[];
    lastResult: string;
    safeNextAction: string;
    startedAt: string;
    completedAt: string;
    lastAffectedCounts?: Record<string, number>;
    lastError?: string;
    nextRunAt?: string;
};
/** Retention run record. */
export type RetentionRun = {
    startAt: string;
    endAt: string;
    lastResult: string;
    lastAffectedCounts: Record<string, number>;
    auditId?: number;
    lastError?: string;
};
/** Retention runs list response. */
export type RetentionRunsListResponse = {
    runs: RetentionRun[];
    nextOffset: number;
    hasMore: boolean;
};
/** Retention store breakdown. */
export type RetentionStoreBreakdown = {
    store: string;
    retentionClass: string;
    candidateCount: number;
    estimatedAffected: number;
    sampleSubjects: string[];
    legalHoldCount: number;
};
/** What `listRuns` asks for. */
export type RetentionRunsPage = {
    /** Page size. At least 1. Default 25. */
    limit?: number;
    /** Number of runs to skip. At least 0. */
    offset?: number;
};
/** Retention policies and their runs. */
export declare class RetentionClient {
    private readonly request;
    constructor(request: ApiRequester);
    /** List bounded retention policies. */
    list(options?: RequestOptions): Promise<RetentionPolicyListResponse>;
    /**
     * Get a tenant's bounded retention policies.
     * @param tenantSlug Tenant slug.
     */
    get(tenantSlug: string, options?: RequestOptions): Promise<RetentionPolicyListResponse>;
    /**
     * Create or replace a tenant's bounded retention policy.
     * @param tenantSlug Tenant slug.
     */
    upsert(tenantSlug: string, body: RetentionPolicyUpsertRequest, options?: RequestOptions): Promise<RetentionPolicy>;
    /**
     * Delete a tenant's bounded retention policy.
     * @param tenantSlug Tenant slug.
     */
    delete(tenantSlug: string, options?: RequestOptions): Promise<void>;
    /**
     * Apply a tenant retention run.
     * @param tenantSlug Tenant slug.
     */
    apply(tenantSlug: string, options?: RequestOptions): Promise<RetentionRunPreview>;
    /**
     * Preview a tenant retention run.
     * @param tenantSlug Tenant slug.
     */
    preview(tenantSlug: string, options?: RequestOptions): Promise<RetentionRunPreview>;
    /**
     * List tenant retention runs.
     * @param tenantSlug Tenant slug.
     */
    listRuns(tenantSlug: string, query?: RetentionRunsPage, options?: RequestOptions): Promise<RetentionRunsListResponse>;
}

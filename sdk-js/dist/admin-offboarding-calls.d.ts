import { type ApiRequester, type RequestOptions } from "./request.js";
/** Cancellation request. */
export type OffboardingCancelRequest = {
    reason: string;
};
/** Offboarding export response. */
export type OffboardingExportResponse = {
    requestUuid: string;
    checksumSha256: string;
    byteSize: number;
    recordCount: number;
    generatedAt: string;
    expiresAt: string;
    previewInventoryDigest: string;
};
/** Offboarding preview response. */
export type OffboardingPreviewResponse = {
    requestUuid: string;
    generatedAt: string;
    expiresAt: string;
    stores: OffboardingPreviewStore[];
    previewInventoryDigest: string;
    complete: boolean;
    partial: boolean;
    exclusions?: OffboardingPreviewExclusion[];
};
/** Offboarding request body. */
export type OffboardingRequestCreate = {
    /** At least 1 character. */
    confirmation: string;
};
/** Offboarding request response. */
export type OffboardingRequest = {
    requestUuid: string;
    state: OffboardingRequestState;
    requestedAt: string;
};
/** Offboarding request response state. */
export type OffboardingRequestState = "preview" | "requested" | "exporting" | "exported" | "confirming" | "confirmed" | "waiver_requested" | "waiver_approved" | "fencing" | "revoking" | "deleting" | "complete" | "failed" | "cancelled";
/** Offboarding schedule. */
export type OffboardingSchedule = {
    tenantSlug: string;
    effectiveAt: string;
    gracePeriodDays: number;
    reason: string;
    status: string;
    updatedAt: string;
};
/** Offboarding schedule list response. */
export type OffboardingScheduleListResponse = {
    schedules: OffboardingSchedule[];
};
/** Offboarding schedule request. */
export type OffboardingScheduleRequest = {
    tenantSlug: string;
    effectiveAt: string;
    gracePeriodDays: number;
    reason: string;
    status?: string;
};
/** Tenant offboarding exclusion. */
export type OffboardingPreviewExclusion = {
    store: string;
    reason: string;
};
/** Tenant offboarding preview item. */
export type OffboardingPreviewStore = {
    store: string;
    kind: string;
    retention_class: string;
    estimated_count: number;
    source_authority?: string;
};
/** Tenant offboarding receipt. */
export type OffboardingReceiptResponse = {
    company_id: number;
    requested_by_kind: string;
    requested_at: string;
    completed_at: string;
    final_state: OffboardingReceiptResponseFinalState;
    per_store: OffboardingReceiptStore[];
    sha256: string;
    waiver?: OffboardingWaiver;
};
/** Tenant offboarding receipt final state. */
export type OffboardingReceiptResponseFinalState = "preview" | "requested" | "exporting" | "exported" | "confirming" | "confirmed" | "waiver_requested" | "waiver_approved" | "fencing" | "revoking" | "deleting" | "complete" | "failed" | "cancelled";
/** Tenant receipt per store. */
export type OffboardingReceiptStore = {
    store: string;
    retention_class: string;
    deleted_count: number;
    retained_exceptions_count: number;
};
/** Tenant receipt waiver. */
export type OffboardingWaiver = {
    role: string;
    timestamp: string;
};
/** A company's offboarding: schedule, export, execute and receipt. */
export declare class OffboardingCalls {
    protected readonly request: ApiRequester;
    constructor(request: ApiRequester);
    /** Request tenant offboarding. */
    requestOffboarding(body: OffboardingRequestCreate, options?: RequestOptions): Promise<OffboardingRequest>;
    /** Acknowledge the saved offboarding export. */
    acknowledge(requestUuid: string, options?: RequestOptions): Promise<OffboardingRequest>;
    /** Execute destructive tenant offboarding. */
    execute(requestUuid: string, options?: RequestOptions): Promise<OffboardingReceiptResponse>;
    /** Build the tenant offboarding export. */
    export(requestUuid: string, options?: RequestOptions): Promise<OffboardingExportResponse>;
    /** Preview tenant offboarding inventory. */
    preview(requestUuid: string, options?: RequestOptions): Promise<OffboardingPreviewResponse>;
    /** Get the destructive offboarding receipt. */
    receipt(requestUuid: string, options?: RequestOptions): Promise<OffboardingReceiptResponse>;
    /** Retry destructive tenant offboarding. */
    retry(requestUuid: string, options?: RequestOptions): Promise<OffboardingReceiptResponse>;
    /** Schedule a delayed offboarding. */
    schedule(body: OffboardingScheduleRequest, options?: RequestOptions): Promise<OffboardingSchedule>;
    /** List all offboarding schedules. */
    listSchedules(options?: RequestOptions): Promise<OffboardingScheduleListResponse>;
    /**
     * Get a tenant's offboarding schedule.
     * @param tenantSlug 3 to 100 characters.
     */
    getSchedule(tenantSlug: string, options?: RequestOptions): Promise<OffboardingSchedule>;
    /**
     * Cancel a scheduled offboarding.
     * @param tenantSlug 3 to 100 characters.
     */
    cancelSchedule(tenantSlug: string, body: OffboardingCancelRequest, options?: RequestOptions): Promise<OffboardingSchedule>;
    /** Get tenant offboarding request. */
    getRequest(requestUuid: string, options?: RequestOptions): Promise<OffboardingRequest>;
    /** Cancel tenant offboarding request. */
    cancelRequest(requestUuid: string, body: OffboardingCancelRequest, options?: RequestOptions): Promise<OffboardingRequest>;
    /** Confirm tenant offboarding request. */
    confirmRequest(requestUuid: string, options?: RequestOptions): Promise<OffboardingRequest>;
}

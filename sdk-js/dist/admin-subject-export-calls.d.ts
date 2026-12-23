import { type ApiRequester, type CompanyRequestOptions } from "./request.js";
/** Artifact scope: access or portability. */
export type SubjectExportArtifactScope = "access" | "portability";
/** Subject export create request. */
export type SubjectExportCreateRequest = {
    /** Tenant-scoped opaque subject identifier. */
    opaqueSubjectId: string;
    /** Export scope: access, portability, or both. */
    scope: SubjectExportScope;
    /** Stable key for retry-safe creation. */
    idempotencyKey: string;
};
/** Export scope: access, portability, or both. */
export type SubjectExportScope = "access" | "portability" | "both";
/** Subject export list response. */
export type SubjectExportListResponse = {
    requests: SubjectExport[];
};
/** Subject export response. */
export type SubjectExport = {
    id: string;
    opaqueSubjectId: string;
    idempotencyKey: string;
    requestedAt: string;
    expiresAt: string;
    state: SubjectExportStatus;
    scope: SubjectExportScope;
    completedAt?: string;
    error?: string;
    lastProgressAt?: string;
};
/** Subject export response state. */
export type SubjectExportStatus = "queued" | "running" | "complete" | "failed" | "cancelled" | "expired";
/** Exports of everything held about one person. */
export declare class SubjectExportCalls {
    protected readonly request: ApiRequester;
    constructor(request: ApiRequester);
    /** Queue a subject export. */
    create(body: SubjectExportCreateRequest, options?: CompanyRequestOptions): Promise<SubjectExport>;
    /**
     * List subject exports.
     * @param limit Maximum number of exports to return. 1 to 1000.
     */
    list(limit?: number, options?: CompanyRequestOptions): Promise<SubjectExportListResponse>;
    /**
     * Get subject export status.
     * @param requestId Subject export request UUID.
     */
    get(requestId: string, options?: CompanyRequestOptions): Promise<SubjectExport>;
    /**
     * Cancel a subject export.
     * @param requestId Subject export request UUID.
     */
    cancel(requestId: string, options?: CompanyRequestOptions): Promise<SubjectExport>;
    /**
     * Force a queued subject export.
     * @param requestId Subject export request UUID.
     */
    force(requestId: string, options?: CompanyRequestOptions): Promise<SubjectExport>;
}

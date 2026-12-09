import { type VerifiedDownload, type VerifiedDownloadStream } from "./download-stream.js";
import type { RequestOptions } from "./index.js";
/** What a subject export covers. A request may ask for both; each artifact is access or portability. */
export type SubjectExportScope = "access" | "portability" | "both";
/** The artifact a download names: the server serves access or portability, never both at once. */
export type SubjectExportArtifactScope = Exclude<SubjectExportScope, "both">;
export type SubjectExportStatus = "queued" | "running" | "complete" | "failed" | "cancelled" | "expired";
/** The status of one subject export request, as create, get, list, cancel and force return it. */
export type SubjectExport = {
    id: string;
    opaqueSubjectId: string;
    scope: SubjectExportScope;
    state: SubjectExportStatus;
    idempotencyKey: string;
    requestedAt: string;
    expiresAt: string;
    completedAt?: string;
    lastProgressAt?: string;
    error?: string;
};
export type SubjectExportListResponse = {
    requests: SubjectExport[];
};
/** The body for POST /admin/subject-exports. idempotencyKey makes a retry safe. */
export type SubjectExportCreateRequest = {
    opaqueSubjectId: string;
    scope: SubjectExportScope;
    idempotencyKey: string;
};
/** A subject export bundle held in memory, after its length and SHA-256 matched the server's headers. */
export type SubjectExportDownload = VerifiedDownload;
/**
 * A subject export bundle as it arrives. The body errors if it runs past or ends short of `byteSize`;
 * `checksumSha256` is the server's digest, which the caller checks against the bytes it stored.
 */
export type SubjectExportDownloadStream = VerifiedDownloadStream;
/** force's options: companySlug names the tenant that owns the export. */
export type SubjectExportForceOptions = RequestOptions & {
    companySlug?: string;
};
type AdminRequester = <T>(method: string, path: string, body?: unknown, options?: RequestOptions) => Promise<T>;
type AdminDownloader = (path: string, options?: RequestOptions) => Promise<SubjectExportDownloadStream>;
export declare class SubjectExportClient {
    private readonly request;
    private readonly downloadBinary;
    constructor(request: AdminRequester, downloadBinary: AdminDownloader);
    create(body: SubjectExportCreateRequest, options?: RequestOptions): Promise<SubjectExport>;
    /** Lists the tenant's subject exports, newest first. The server default is 100; it accepts 1 to 1000. */
    list(limit?: number, options?: RequestOptions): Promise<SubjectExportListResponse>;
    get(requestId: string, options?: RequestOptions): Promise<SubjectExport>;
    /** Stops a queued or running export and returns its cancelled status. */
    cancel(requestId: string, options?: RequestOptions): Promise<SubjectExport>;
    /**
     * Returns one artifact of a completed export as it arrives, for a bundle too large to hold in memory;
     * scope names the artifact. An expired export answers 410: request a new export. Pass options.signal
     * to stop the transfer.
     */
    downloadStream(requestId: string, scope: SubjectExportArtifactScope, options?: RequestOptions): Promise<SubjectExportDownloadStream>;
    /** Returns one artifact of a completed export with verified checksum and length, up to 64 MiB. */
    download(requestId: string, scope: SubjectExportArtifactScope, options?: RequestOptions): Promise<SubjectExportDownload>;
    /**
     * Restarts a stuck export. The route is system-admin only and names the owning tenant in companySlug;
     * without one the client's actingCompanySlug is sent.
     */
    force(requestId: string, options?: SubjectExportForceOptions): Promise<SubjectExport>;
}
export {};

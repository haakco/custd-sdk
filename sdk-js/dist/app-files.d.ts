import { type AppFileRecord, AppFilesCalls } from "./app-files-calls.js";
import { type ApiRequester, type ApiResponder, type RequestOptions } from "./request.js";
/** Default parallel uploads used by bulkImportFiles. */
export declare const DEFAULT_BULK_IMPORT_CONCURRENCY = 4;
export type AppFileUploadOptions = RequestOptions & {
    profile?: string;
    filename?: string;
    declaredContentType?: string;
    contentSha256?: string;
};
export type AppFileReplaceContentOptions = RequestOptions & {
    filename?: string;
    declaredContentType?: string;
    contentSha256?: string;
};
export type DownloadFileByGrantQuery = {
    organisationId?: string;
    environmentId?: string;
};
export type BulkImportFileItem = {
    idempotencyKey: string;
    data: Uint8Array | (() => Uint8Array | Promise<Uint8Array>);
    profile?: string;
    filename?: string;
    declaredContentType?: string;
    contentSha256?: string;
};
export type BulkImportFileFailure = {
    idempotencyKey: string;
    error: unknown;
};
export type BulkImportFilesProgress = {
    uploaded: number;
    skipped: number;
    failed: number;
    total: number;
};
export type BulkImportFilesOptions = RequestOptions & {
    concurrency?: number;
    onProgress?: (progress: BulkImportFilesProgress) => void;
};
export type BulkImportFilesResult = {
    uploaded: number;
    skipped: number;
    failed: number;
    durationMs: number;
    failures: BulkImportFileFailure[];
};
/** Multi-tenant private files, signed download grants, package-bounded quotas, and client S3 buckets. */
export declare class AppFilesClient extends AppFilesCalls {
    private readonly respondPublic;
    constructor(request: ApiRequester, respond: ApiResponder, respondPublic: ApiResponder);
    /** Upload a private file for an organisation. Supports idempotencyKey and contentSha256 headers. */
    uploadFile(orgId: string, content: Uint8Array, options?: AppFileUploadOptions): Promise<AppFileRecord>;
    /** Replace an existing private file's content. */
    replaceFileContent(orgId: string, fileId: string, content: Uint8Array, options?: AppFileReplaceContentOptions): Promise<AppFileRecord>;
    /** Download file bytes using a signed grant token (no bearer token required). */
    downloadFile(grantToken: string, query?: DownloadFileByGrantQuery, options?: RequestOptions): Promise<Uint8Array>;
    /**
     * Resumable bulk upload helper. Chunks `lookupIdempotencyKeys` at max 500 keys, skips files
     * that already exist (or repeat an earlier key in the batch), and uploads the remainder with
     * bounded concurrency (default 4).
     */
    bulkImportFiles(orgId: string, items: readonly BulkImportFileItem[], options?: BulkImportFilesOptions): Promise<BulkImportFilesResult>;
}

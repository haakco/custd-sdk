import type { RequestOptions } from "./index.js";
type AppFilesRequester = <T>(method: string, path: string, body?: unknown, options?: RequestOptions, headers?: Record<string, string>) => Promise<T>;
type AppFilesDownloader = (path: string, options?: RequestOptions) => Promise<Uint8Array>;
/** Maximum keys accepted by a single lookup-idempotency request. */
export declare const MAX_IDEMPOTENCY_LOOKUP_KEYS = 500;
/** Default parallel uploads used by bulkImportFiles. */
export declare const DEFAULT_BULK_IMPORT_CONCURRENCY = 4;
export type AppFileRecord = {
    fileId: string;
    companyId: string;
    projectId: string;
    environmentId: string;
    organisationId: string;
    profile: string;
    originalFilename: string;
    declaredContentType: string;
    detectedContentType: string;
    byteSize: number;
    sha256Hex: string;
    currentVersionId: string;
    createdBySubject: string;
    createdAt: string;
    updatedAt: string;
};
export type AppFileListResponse = {
    files: AppFileRecord[];
    total: number;
};
export type AppFileListQuery = {
    profile?: string;
    limit?: number;
    offset?: number;
};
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
export type CreateFileDownloadGrantRequest = {
    disposition: string;
    ttlSeconds: number;
};
export type FileDownloadGrantResponse = {
    grantToken: string;
    downloadUrl: string;
    disposition: string;
    expiresAt: string;
};
export type DownloadFileByGrantQuery = {
    organisationId?: string;
    environmentId?: string;
};
export type FileUsageRecord = {
    companyId: string;
    environmentId: string;
    organisationId: string;
    usedBytes: number;
    fileCount: number;
    maxBytes: number;
    maxFiles: number;
    packageMaxBytes: number;
    packageMaxFiles: number;
};
export type SetFileQuotaRequest = {
    maxBytes: number;
    maxFiles: number;
};
export type IdempotencyFileMatch = {
    idempotencyKey: string;
    file: AppFileRecord;
};
export type LookupIdempotencyKeysRequest = {
    keys: string[];
};
export type LookupIdempotencyKeysResponse = {
    matches: IdempotencyFileMatch[];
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
export type BucketConnection = {
    endpoint: string;
    bucket: string;
    region: string;
    pathStyle: boolean;
};
export type BucketUsage = {
    observedBytes: number | null;
    observedObjectCount: number | null;
    observedAt: string | null;
    stale: boolean;
};
export type BucketVersioning = {
    mode: string;
    noncurrentRetentionDays?: number;
    state: string;
    appliedMode?: string;
    appliedRetentionDays?: number;
    appliedAt?: string;
    error?: string;
};
export type EnvironmentBucket = {
    bucketId: string;
    companyId: string;
    projectId: string;
    environmentId: string;
    name: string;
    bucketName?: string;
    status: string;
    statusMessage?: string;
    encryption: string;
    accessKeyHint?: string;
    connection?: BucketConnection;
    maximumBytes?: number;
    usage?: BucketUsage;
    versioning?: BucketVersioning;
    createdBySubject: string;
    createdAt: string;
    updatedAt: string;
};
export type ListEnvironmentBucketsResponse = {
    buckets: EnvironmentBucket[];
};
export type CreateEnvironmentBucketRequest = {
    name: string;
    encryption?: string;
    maximumBytes?: number;
    versioning?: string;
    noncurrentRetentionDays?: number;
};
export type UpdateEnvironmentBucketVersioningRequest = {
    versioning: string;
    noncurrentRetentionDays?: number;
};
export type BucketObjectVersion = {
    key: string;
    versionId: string;
    isLatest: boolean;
    isDeleteMarker: boolean;
    size: number;
    lastModified?: string;
    etag?: string;
};
export type BucketObjectVersionPage = {
    versions: BucketObjectVersion[];
    nextKeyMarker?: string;
    nextVersionIdMarker?: string;
    truncated: boolean;
};
export type ListBucketVersionsQuery = {
    prefix?: string;
    keyMarker?: string;
    versionIdMarker?: string;
    limit?: number;
};
export type RestoreBucketObjectRequest = {
    key: string;
    versionId: string;
    confirm: boolean;
};
export type BucketObjectRestoreResult = {
    key: string;
    sourceVersionId: string;
    restoredVersionId?: string;
    etag?: string;
    restoredAt: string;
};
export type BucketCredentialSummary = {
    uuid: string;
    accessKeyHint: string;
    state: string;
    createdAt: string;
    activatedAt: string | null;
    revokedAt: string | null;
};
export type ListBucketCredentialsResponse = {
    credentials: BucketCredentialSummary[];
};
/** Returned once when issuing a bucket credential. Never log `secretAccessKey`. */
export type IssuedBucketCredential = {
    credentialId: string;
    accessKeyId: string;
    secretAccessKey: string;
    accessKeyHint: string;
    state: string;
    createdAt: string;
    connection?: BucketConnection;
};
/** Multi-tenant private files, signed download grants, package-bounded quotas, and client S3 buckets. */
export declare class AppFilesClient {
    private readonly request;
    private readonly downloadAuthenticated;
    private readonly downloadPublic;
    constructor(request: AppFilesRequester, downloadAuthenticated: AppFilesDownloader, downloadPublic: AppFilesDownloader);
    /** Upload a private file for an organisation. Supports idempotencyKey and contentSha256 headers. */
    uploadFile(orgId: string, content: Uint8Array, options?: AppFileUploadOptions): Promise<AppFileRecord>;
    /** Replace an existing private file's content. */
    replaceFileContent(orgId: string, fileId: string, content: Uint8Array, options?: AppFileReplaceContentOptions): Promise<AppFileRecord>;
    /** List private files for an organisation. */
    listFiles(orgId: string, query?: AppFileListQuery, options?: RequestOptions): Promise<AppFileListResponse>;
    /** Get private file metadata. */
    getFile(orgId: string, fileId: string, options?: RequestOptions): Promise<AppFileRecord>;
    /** Create a short-lived signed download grant for a file. */
    createDownloadGrant(orgId: string, fileId: string, request: CreateFileDownloadGrantRequest, options?: RequestOptions): Promise<FileDownloadGrantResponse>;
    /** Download file bytes using a signed grant token (no bearer token required). */
    downloadFile(grantToken: string, query?: DownloadFileByGrantQuery, options?: RequestOptions): Promise<Uint8Array>;
    /** Delete a private file. */
    deleteFile(orgId: string, fileId: string, options?: RequestOptions): Promise<void>;
    /** Get organisation storage usage and package limits (includes packageMaxBytes and packageMaxFiles). */
    getFileUsage(orgId: string, options?: RequestOptions): Promise<FileUsageRecord>;
    /** Set organisation storage quota within package bounds. */
    setFileQuota(orgId: string, request: SetFileQuotaRequest, options?: RequestOptions): Promise<FileUsageRecord>;
    /** Export organisation files as a deterministic tar.gz archive. */
    exportOrganisationFiles(orgId: string, options?: RequestOptions): Promise<Uint8Array>;
    /** Lookup active files by idempotency keys (max 500 keys per request). */
    lookupIdempotencyKeys(orgId: string, keys: string[], options?: RequestOptions): Promise<LookupIdempotencyKeysResponse>;
    /**
     * Resumable bulk upload helper. Chunks `lookupIdempotencyKeys` at max 500 keys, skips files
     * that already exist (or repeat an earlier key in the batch), and uploads the remainder with
     * bounded concurrency (default 4).
     */
    bulkImportFiles(orgId: string, items: readonly BulkImportFileItem[], options?: BulkImportFilesOptions): Promise<BulkImportFilesResult>;
    /** Create a client S3 bucket for an environment. */
    createBucket(envId: string, request: CreateEnvironmentBucketRequest, options?: RequestOptions): Promise<EnvironmentBucket>;
    /** List client S3 buckets for an environment. */
    listBuckets(envId: string, options?: RequestOptions): Promise<ListEnvironmentBucketsResponse>;
    /** Get a client S3 bucket. */
    getBucket(envId: string, bucketId: string, options?: RequestOptions): Promise<EnvironmentBucket>;
    /** Retire a client S3 bucket. */
    deleteBucket(envId: string, bucketId: string, options?: RequestOptions): Promise<void>;
    /** Update client S3 bucket versioning settings. */
    updateBucketVersioning(envId: string, bucketId: string, request: UpdateEnvironmentBucketVersioningRequest, options?: RequestOptions): Promise<EnvironmentBucket>;
    /** List object versions in a client S3 bucket. */
    listBucketVersions(envId: string, bucketId: string, query?: ListBucketVersionsQuery, options?: RequestOptions): Promise<BucketObjectVersionPage>;
    /** Restore a historical object version in a client S3 bucket. */
    restoreBucketObject(envId: string, bucketId: string, request: RestoreBucketObjectRequest, options?: RequestOptions): Promise<BucketObjectRestoreResult>;
    /** List credentials for a client S3 bucket. */
    listBucketCredentials(envId: string, bucketId: string, options?: RequestOptions): Promise<ListBucketCredentialsResponse>;
    /** Issue an access key credential for a client S3 bucket. Secret key is returned once. */
    issueBucketCredential(envId: string, bucketId: string, options?: RequestOptions): Promise<IssuedBucketCredential>;
    /** Revoke a client S3 bucket credential. */
    revokeBucketCredential(envId: string, bucketId: string, credentialId: string, options?: RequestOptions): Promise<void>;
}
export {};

import { type ApiRequester, type ApiResponder, type RequestOptions } from "./request.js";
/** Bucket connection. */
export type BucketConnection = {
    endpoint: string;
    bucket: string;
    region: string;
    pathStyle: boolean;
};
/** Bucket response. */
export type EnvironmentBucket = {
    bucketId: string;
    companyId: string;
    projectId: string;
    environmentId: string;
    name: string;
    status: string;
    encryption: string;
    createdBySubject: string;
    createdAt: string;
    updatedAt: string;
    accessKeyHint?: string;
    bucketName?: string;
    connection?: BucketConnection;
    maximumBytes?: number;
    statusMessage?: string;
    usage?: BucketUsage;
    versioning?: BucketVersioning;
};
/** Bucket usage. */
export type BucketUsage = {
    observedBytes: number | null;
    observedObjectCount: number | null;
    observedAt: string | null;
    stale: boolean;
};
/** Bucket versioning. */
export type BucketVersioning = {
    mode: string;
    state: string;
    appliedAt?: string;
    appliedMode?: string;
    appliedRetentionDays?: number;
    error?: string;
    noncurrentRetentionDays?: number;
};
/** Create bucket request. */
export type CreateEnvironmentBucketRequest = {
    name: string;
    encryption?: string;
    maximumBytes?: number;
    noncurrentRetentionDays?: number;
    versioning?: string;
};
/** Create grant request. */
export type CreateFileDownloadGrantRequest = {
    disposition: string;
    ttlSeconds: number;
};
/** Credential summary. */
export type BucketCredentialSummary = {
    uuid: string;
    accessKeyHint: string;
    state: string;
    createdAt: string;
    activatedAt: string | null;
    revokedAt: string | null;
};
/** File record. */
export type AppFileRecord = {
    fileId: string;
    currentVersionId: string;
    profile: string;
    createdBySubject: string;
    createdAt: string;
    updatedAt: string;
    companyId: string;
    projectId: string;
    environmentId: string;
    organisationId: string;
    originalFilename: string;
    byteSize: number;
    sha256Hex: string;
    declaredContentType: string;
    detectedContentType: string;
};
/** Grant response. */
export type FileDownloadGrantResponse = {
    /** Secret: never log it. */
    grantToken: string;
    /** Secret: never log it. */
    downloadUrl: string;
    disposition: string;
    expiresAt: string;
};
/** Idempotency file match. */
export type IdempotencyFileMatch = {
    idempotencyKey: string;
    file: AppFileRecord;
};
/** Issued credential response. */
export type IssuedBucketCredential = {
    credentialId: string;
    accessKeyId: string;
    /** Secret: never log it. */
    secretAccessKey: string;
    accessKeyHint: string;
    state: string;
    createdAt: string;
    connection?: BucketConnection;
};
/** List buckets response. */
export type ListEnvironmentBucketsResponse = {
    buckets: EnvironmentBucket[];
};
/** List credentials response. */
export type ListBucketCredentialsResponse = {
    credentials: BucketCredentialSummary[];
};
/** List files response. */
export type AppFileListResponse = {
    files: AppFileRecord[];
    total: number;
};
/** Lookup idempotency keys response. */
export type LookupIdempotencyKeysResponse = {
    matches: IdempotencyFileMatch[];
};
/** Object restore result. */
export type BucketObjectRestoreResult = {
    key: string;
    sourceVersionId: string;
    restoredAt: string;
    etag?: string;
    restoredVersionId?: string;
};
/** Object version. */
export type BucketObjectVersion = {
    key: string;
    versionId: string;
    isLatest: boolean;
    isDeleteMarker: boolean;
    size: number;
    etag?: string;
    lastModified?: string;
};
/** Object version page. */
export type BucketObjectVersionPage = {
    versions: BucketObjectVersion[];
    truncated: boolean;
    nextKeyMarker?: string;
    nextVersionIdMarker?: string;
};
/** Restore bucket object request. */
export type RestoreBucketObjectRequest = {
    key: string;
    versionId: string;
    confirm: boolean;
};
/** Set quota request. */
export type SetFileQuotaRequest = {
    maxBytes: number;
    maxFiles: number;
};
/** Update bucket versioning request. */
export type UpdateEnvironmentBucketVersioningRequest = {
    versioning: string;
    noncurrentRetentionDays?: number;
};
/** Usage record. */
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
/** What `listFiles` asks for. */
export type AppFileListQuery = {
    /** Optional file profile filter. */
    profile?: string;
    /** Maximum files returned. */
    limit?: number;
    /** Result pagination offset. */
    offset?: number;
};
/** What `listBucketVersions` asks for. */
export type ListBucketVersionsQuery = {
    /** Optional object key prefix filter. */
    prefix?: string;
    /** Pagination key marker. */
    keyMarker?: string;
    /** Pagination version ID marker (requires keyMarker). */
    versionIdMarker?: string;
    /** Maximum versions returned (1-1000). */
    limit?: number;
};
/** Organisation files and file buckets. */
export declare class AppFilesCalls {
    protected readonly request: ApiRequester;
    protected readonly respond: ApiResponder;
    constructor(request: ApiRequester, respond: ApiResponder);
    /**
     * Export organisation files as a deterministic tar.gz archive.
     * @param orgId Owning organisation UUID.
     */
    exportOrganisationFiles(orgId: string, options?: RequestOptions): Promise<Uint8Array>;
    /**
     * List private files for an organisation.
     * @param orgId Owning organisation UUID.
     */
    listFiles(orgId: string, query?: AppFileListQuery, options?: RequestOptions): Promise<AppFileListResponse>;
    /**
     * Lookup active files by idempotency keys.
     * @param orgId Owning organisation UUID.
     */
    lookupIdempotencyKeys(orgId: string, keys: string[], options?: RequestOptions): Promise<LookupIdempotencyKeysResponse>;
    /**
     * Get private file metadata.
     * @param orgId Owning organisation UUID.
     * @param fileId File UUID.
     */
    getFile(orgId: string, fileId: string, options?: RequestOptions): Promise<AppFileRecord>;
    /**
     * Delete a private file.
     * @param orgId Owning organisation UUID.
     * @param fileId File UUID.
     */
    deleteFile(orgId: string, fileId: string, options?: RequestOptions): Promise<void>;
    /**
     * Create a signed download grant.
     * @param orgId Owning organisation UUID.
     * @param fileId File UUID.
     */
    createDownloadGrant(orgId: string, fileId: string, body: CreateFileDownloadGrantRequest, options?: RequestOptions): Promise<FileDownloadGrantResponse>;
    /**
     * Set organisation storage quota within package bounds.
     * @param orgId Owning organisation UUID.
     */
    setFileQuota(orgId: string, body: SetFileQuotaRequest, options?: RequestOptions): Promise<FileUsageRecord>;
    /**
     * Get organisation storage usage and package limits.
     * @param orgId Owning organisation UUID.
     */
    getFileUsage(orgId: string, options?: RequestOptions): Promise<FileUsageRecord>;
    /**
     * Create a client S3 bucket.
     * @param envId Project environment UUID.
     */
    createBucket(envId: string, body: CreateEnvironmentBucketRequest, options?: RequestOptions): Promise<EnvironmentBucket>;
    /**
     * List client S3 buckets for an environment.
     * @param envId Project environment UUID.
     */
    listBuckets(envId: string, options?: RequestOptions): Promise<ListEnvironmentBucketsResponse>;
    /**
     * Get a client S3 bucket.
     * @param envId Project environment UUID.
     * @param bucketId Bucket UUID.
     */
    getBucket(envId: string, bucketId: string, options?: RequestOptions): Promise<EnvironmentBucket>;
    /**
     * Retire a client S3 bucket.
     * @param envId Project environment UUID.
     * @param bucketId Bucket UUID.
     */
    deleteBucket(envId: string, bucketId: string, options?: RequestOptions): Promise<void>;
    /**
     * Issue an access key credential for a client S3 bucket.
     * @param envId Project environment UUID.
     * @param bucketId Bucket UUID.
     */
    issueBucketCredential(envId: string, bucketId: string, options?: RequestOptions): Promise<IssuedBucketCredential>;
    /**
     * List credentials for a client S3 bucket.
     * @param envId Project environment UUID.
     * @param bucketId Bucket UUID.
     */
    listBucketCredentials(envId: string, bucketId: string, options?: RequestOptions): Promise<ListBucketCredentialsResponse>;
    /**
     * Revoke a client S3 bucket credential.
     * @param envId Project environment UUID.
     * @param bucketId Bucket UUID.
     * @param credentialId Bucket credential UUID.
     */
    revokeBucketCredential(envId: string, bucketId: string, credentialId: string, options?: RequestOptions): Promise<void>;
    /**
     * Restore a historical object version.
     * @param envId Project environment UUID.
     * @param bucketId Bucket UUID.
     */
    restoreBucketObject(envId: string, bucketId: string, body: RestoreBucketObjectRequest, options?: RequestOptions): Promise<BucketObjectRestoreResult>;
    /**
     * Update client S3 bucket versioning.
     * @param envId Project environment UUID.
     * @param bucketId Bucket UUID.
     */
    updateBucketVersioning(envId: string, bucketId: string, body: UpdateEnvironmentBucketVersioningRequest, options?: RequestOptions): Promise<EnvironmentBucket>;
    /**
     * List object versions in a client S3 bucket.
     * @param envId Project environment UUID.
     * @param bucketId Bucket UUID.
     */
    listBucketVersions(envId: string, bucketId: string, query?: ListBucketVersionsQuery, options?: RequestOptions): Promise<BucketObjectVersionPage>;
}

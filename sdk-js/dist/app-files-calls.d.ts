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
/** Config bundle. */
export type SqliteBackupConfigBundle = {
    endpoint: string;
    bucket: string;
    region: string;
    backupPath: string;
    /** Secret: never log it. */
    heartbeatUrl: string;
    linuxYaml: string;
    linuxInstallGuide: string;
    dockerYaml: string;
    dockerInstallGuide: string;
    windowsYaml: string;
    windowsInstallGuide: string;
    restoreCommand: string;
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
/** Limits. */
export type SqliteBackupLimits = {
    maxDatabaseBytes: number;
    maxStoredBytesPerDatabase: number;
    heartbeatRateLimitPerMinute: number;
    maxRestoreDownloadsPerDay: number;
    lagAlertSeconds: number;
    lagFailedSeconds: number;
    dataLocation: string;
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
/** Operation. */
export type SqliteBackupOperation = {
    uuid: string;
    operationType: string;
    status: string;
    attempt: number;
    targetTimestamp: string | null;
    targetEnvironmentUuid: string | null;
    targetSqliteOperationUuid: string | null;
    databaseBytes: number;
    integrityStatus: string | null;
    integrityDetail: string | null;
    failureReason: string | null;
    /** Secret: never log it. */
    downloadUrl: string | null;
    downloadObjectKey: string | null;
    downloadExpiresAt: string | null;
    startedAt: string | null;
    finishedAt: string | null;
    createdAt: string;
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
/** Sqlite backup create request. */
export type SqliteBackupCreateRequest = {
    name: string;
    dbPathHint?: string;
    purchaseKey?: string;
};
/** Sqlite backup created database response. */
export type SqliteBackupCreatedDatabaseResponse = {
    database: SqliteBackupDatabaseResponse;
    replayed: boolean;
    credential?: SqliteBackupIssuedCredentialResponse;
};
/** Sqlite backup database response. */
export type SqliteBackupDatabaseResponse = {
    backupId: string;
    companyId: string;
    projectId: string;
    environmentId: string;
    name: string;
    purchaseKey: string;
    backupPath: string;
    dbPathHint: string;
    retentionDays: number;
    healthStatus: string;
    lagSeconds: number;
    storedBytes: number;
    databaseBytes: number;
    estimatedMonthlyCentsInclVat: number;
    currency: string;
    writeOnce: boolean;
    appendOnly: boolean;
    credentials: BucketCredentialSummary[];
    operations: SqliteBackupOperation[];
    createdBySubject: string;
    createdAt: string;
    updatedAt: string;
    backupsDeletedAt?: string;
    bucket?: string;
    cancelledAt?: string;
    configs?: SqliteBackupConfigBundle;
    dataLocation?: string;
    deleteBackupsAfter?: string;
    encryption?: string;
    endpoint?: string;
    healthReason?: string;
    lastHeartbeatAt?: string;
    lastObservedTxid?: string;
    lastSyncedAt?: string;
    lastVerifiedAt?: string;
    lastVerifyDetail?: string;
    lastVerifyExtensionsNote?: string;
    lastVerifyStatus?: string;
    newestRestoreAt?: string;
    oldestRestoreAt?: string;
    region?: string;
};
/** Sqlite backup health item. */
export type SqliteBackupHealthItem = {
    backupId: string;
    name: string;
    healthStatus: string;
    lagSeconds: number;
    storedBytes: number;
    databaseBytes: number;
    cancelledAt?: string;
    healthReason?: string;
    lastHeartbeatAt?: string;
    lastSyncedAt?: string;
    lastVerifiedAt?: string;
    lastVerifyDetail?: string;
    lastVerifyStatus?: string;
    newestRestoreAt?: string;
    oldestRestoreAt?: string;
};
/** Sqlite backup health response. */
export type SqliteBackupHealthResponse = {
    databases: SqliteBackupHealthItem[];
};
/** Sqlite backup issued credential response. */
export type SqliteBackupIssuedCredentialResponse = {
    credentialId: string;
    accessKeyId: string;
    /** Secret: never log it. */
    secretAccessKey: string;
    accessKeyHint: string;
    state: string;
    createdAt: string;
};
/** Sqlite backup list response. */
export type SqliteBackupListResponse = {
    databases: SqliteBackupDatabaseResponse[];
    totalStoredBytes: number;
    totalEstimatedMonthlyCentsInclVat: number;
    currency: string;
    limits?: SqliteBackupLimits;
};
/** Sqlite backup operations response. */
export type SqliteBackupOperationsResponse = {
    operations: SqliteBackupOperation[];
};
/** Sqlite backup request download request. */
export type SqliteBackupRequestDownloadRequest = {
    targetTimestamp?: string;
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
/** Organisation files */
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
    /**
     * Create a managed SQLite backup database.
     * @param envId Project environment UUID.
     */
    createSqliteBackup(envId: string, body: SqliteBackupCreateRequest, options?: RequestOptions): Promise<SqliteBackupCreatedDatabaseResponse>;
    /**
     * List managed SQLite backups for an environment.
     * @param envId Project environment UUID.
     */
    listSqliteBackups(envId: string, options?: RequestOptions): Promise<SqliteBackupListResponse>;
    /**
     * Get inline-safe SQLite backup health for an environment.
     * @param envId Project environment UUID.
     */
    getSqliteBackupsHealth(envId: string, options?: RequestOptions): Promise<SqliteBackupHealthResponse>;
    /**
     * Get a managed SQLite backup database.
     * @param envId Project environment UUID.
     * @param backupId SQLite backup UUID.
     */
    getSqliteBackup(envId: string, backupId: string, options?: RequestOptions): Promise<SqliteBackupDatabaseResponse>;
    /**
     * Cancel a managed SQLite backup database.
     * @param envId Project environment UUID.
     * @param backupId SQLite backup UUID.
     */
    deleteSqliteBackup(envId: string, backupId: string, options?: RequestOptions): Promise<SqliteBackupDatabaseResponse>;
    /**
     * Rotate an S3 credential for a managed SQLite backup database.
     * @param envId Project environment UUID.
     * @param backupId SQLite backup UUID.
     */
    rotateSqliteBackupCredential(envId: string, backupId: string, options?: RequestOptions): Promise<SqliteBackupIssuedCredentialResponse>;
    /**
     * Revoke an S3 credential for a managed SQLite backup database.
     * @param envId Project environment UUID.
     * @param backupId SQLite backup UUID.
     * @param credentialId SQLite backup credential UUID.
     */
    revokeSqliteBackupCredential(envId: string, backupId: string, credentialId: string, options?: RequestOptions): Promise<void>;
    /**
     * Request a point-in-time SQLite backup restore download.
     * @param envId Project environment UUID.
     * @param backupId SQLite backup UUID.
     */
    requestSqliteBackupDownload(envId: string, backupId: string, body?: SqliteBackupRequestDownloadRequest, options?: RequestOptions): Promise<SqliteBackupOperation>;
    /**
     * List download and verify operations for a managed SQLite backup database.
     * @param envId Project environment UUID.
     * @param backupId SQLite backup UUID.
     */
    listSqliteBackupOperations(envId: string, backupId: string, options?: RequestOptions): Promise<SqliteBackupOperationsResponse>;
    /**
     * Trigger an out-of-band SQLite backup integrity verification.
     * @param envId Project environment UUID.
     * @param backupId SQLite backup UUID.
     */
    triggerSqliteBackupVerify(envId: string, backupId: string, options?: RequestOptions): Promise<SqliteBackupOperation>;
}

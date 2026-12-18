import type { RequestOptions } from "./index.js";

type AppFilesRequester = <T>(
  method: string,
  path: string,
  body?: unknown,
  options?: RequestOptions,
  headers?: Record<string, string>,
) => Promise<T>;

type AppFilesDownloader = (path: string, options?: RequestOptions) => Promise<Uint8Array>;

/** Maximum keys accepted by a single lookup-idempotency request. */
export const MAX_IDEMPOTENCY_LOOKUP_KEYS = 500;

/** Default parallel uploads used by bulkImportFiles. */
export const DEFAULT_BULK_IMPORT_CONCURRENCY = 4;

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
export class AppFilesClient {
  constructor(
    private readonly request: AppFilesRequester,
    private readonly downloadAuthenticated: AppFilesDownloader,
    private readonly downloadPublic: AppFilesDownloader,
  ) {}

  /** Upload a private file for an organisation. Supports idempotencyKey and contentSha256 headers. */
  uploadFile(orgId: string, content: Uint8Array, options: AppFileUploadOptions = {}): Promise<AppFileRecord> {
    const query = buildQuery([
      ["profile", options.profile],
      ["filename", options.filename],
      ["declaredContentType", options.declaredContentType],
    ]);
    const headers: Record<string, string> = {};
    if (options.contentSha256) headers["X-Content-SHA256"] = options.contentSha256;
    return this.request<AppFileRecord>(
      "POST",
      `${orgPath(orgId)}/files${query}`,
      content,
      stripUploadOptions(options),
      Object.keys(headers).length > 0 ? headers : undefined,
    );
  }

  /** Replace an existing private file's content. */
  replaceFileContent(
    orgId: string,
    fileId: string,
    content: Uint8Array,
    options: AppFileReplaceContentOptions = {},
  ): Promise<AppFileRecord> {
    const query = buildQuery([
      ["filename", options.filename],
      ["declaredContentType", options.declaredContentType],
    ]);
    const headers: Record<string, string> = {};
    if (options.contentSha256) headers["X-Content-SHA256"] = options.contentSha256;
    return this.request<AppFileRecord>(
      "PUT",
      `${orgFilePath(orgId, fileId)}/content${query}`,
      content,
      stripUploadOptions(options),
      Object.keys(headers).length > 0 ? headers : undefined,
    );
  }

  /** List private files for an organisation. */
  listFiles(orgId: string, query: AppFileListQuery = {}, options?: RequestOptions): Promise<AppFileListResponse> {
    const qs = buildQuery([
      ["profile", query.profile],
      ["limit", query.limit !== undefined ? String(query.limit) : undefined],
      ["offset", query.offset !== undefined ? String(query.offset) : undefined],
    ]);
    return this.request<AppFileListResponse>("GET", `${orgPath(orgId)}/files${qs}`, undefined, options);
  }

  /** Get private file metadata. */
  getFile(orgId: string, fileId: string, options?: RequestOptions): Promise<AppFileRecord> {
    return this.request<AppFileRecord>("GET", orgFilePath(orgId, fileId), undefined, options);
  }

  /** Create a short-lived signed download grant for a file. */
  createDownloadGrant(
    orgId: string,
    fileId: string,
    request: CreateFileDownloadGrantRequest,
    options?: RequestOptions,
  ): Promise<FileDownloadGrantResponse> {
    return this.request<FileDownloadGrantResponse>("POST", `${orgFilePath(orgId, fileId)}/grants`, request, options);
  }

  /** Download file bytes using a signed grant token (no bearer token required). */
  downloadFile(
    grantToken: string,
    query: DownloadFileByGrantQuery = {},
    options?: RequestOptions,
  ): Promise<Uint8Array> {
    const qs = buildQuery([
      ["organisationId", query.organisationId],
      ["environmentId", query.environmentId],
    ]);
    return this.downloadPublic(`/files/downloads/${encodeURIComponent(grantToken)}${qs}`, options);
  }

  /** Delete a private file. */
  async deleteFile(orgId: string, fileId: string, options?: RequestOptions): Promise<void> {
    await this.request<void>("DELETE", orgFilePath(orgId, fileId), undefined, options);
  }

  /** Get organisation storage usage and package limits (includes packageMaxBytes and packageMaxFiles). */
  getFileUsage(orgId: string, options?: RequestOptions): Promise<FileUsageRecord> {
    return this.request<FileUsageRecord>("GET", `${orgPath(orgId)}/usage`, undefined, options);
  }

  /** Set organisation storage quota within package bounds. */
  setFileQuota(orgId: string, request: SetFileQuotaRequest, options?: RequestOptions): Promise<FileUsageRecord> {
    return this.request<FileUsageRecord>("PUT", `${orgPath(orgId)}/quota`, request, options);
  }

  /** Export organisation files as a deterministic tar.gz archive. */
  exportOrganisationFiles(orgId: string, options?: RequestOptions): Promise<Uint8Array> {
    return this.downloadAuthenticated(`${orgPath(orgId)}/export`, options);
  }

  /** Lookup active files by idempotency keys (max 500 keys per request). */
  lookupIdempotencyKeys(
    orgId: string,
    keys: string[],
    options?: RequestOptions,
  ): Promise<LookupIdempotencyKeysResponse> {
    if (keys.length > MAX_IDEMPOTENCY_LOOKUP_KEYS) {
      throw new Error(`custd: lookupIdempotencyKeys accepts at most ${MAX_IDEMPOTENCY_LOOKUP_KEYS} keys per call`);
    }
    const body: LookupIdempotencyKeysRequest = { keys };
    return this.request<LookupIdempotencyKeysResponse>(
      "POST",
      `${orgPath(orgId)}/files/lookup-idempotency`,
      body,
      options,
    );
  }

  /**
   * Resumable bulk upload helper. Chunks `lookupIdempotencyKeys` at max 500 keys, skips files
   * that already exist (or repeat an earlier key in the batch), and uploads the remainder with
   * bounded concurrency (default 4).
   */
  async bulkImportFiles(
    orgId: string,
    items: readonly BulkImportFileItem[],
    options: BulkImportFilesOptions = {},
  ): Promise<BulkImportFilesResult> {
    const startedAt = Date.now();
    const failures: BulkImportFileFailure[] = [];
    let uploaded = 0;
    let skipped = 0;
    let failed = 0;
    const total = items.length;
    if (total === 0) {
      return { uploaded, skipped, failed, durationMs: Date.now() - startedAt, failures };
    }

    const concurrency = Math.max(1, Math.floor(options.concurrency ?? DEFAULT_BULK_IMPORT_CONCURRENCY));
    const baseRequestOptions = stripBulkOptions(options);
    const uniqueKeys = [...new Set(items.map((item) => item.idempotencyKey))];
    const existingKeys = new Set<string>();

    for (let i = 0; i < uniqueKeys.length; i += MAX_IDEMPOTENCY_LOOKUP_KEYS) {
      const chunk = uniqueKeys.slice(i, i + MAX_IDEMPOTENCY_LOOKUP_KEYS);
      const response = await this.lookupIdempotencyKeys(orgId, chunk, baseRequestOptions);
      for (const match of response.matches ?? []) {
        existingKeys.add(match.idempotencyKey);
      }
    }

    const pending: BulkImportFileItem[] = [];
    const queuedKeys = new Set<string>();
    for (const item of items) {
      if (existingKeys.has(item.idempotencyKey) || queuedKeys.has(item.idempotencyKey)) {
        skipped += 1;
        continue;
      }
      queuedKeys.add(item.idempotencyKey);
      pending.push(item);
    }

    const reportProgress = () => {
      options.onProgress?.({ uploaded, skipped, failed, total });
    };
    if (skipped > 0) reportProgress();

    let nextIndex = 0;
    const workerCount = Math.min(concurrency, pending.length);
    const workers = Array.from({ length: workerCount }, async () => {
      while (nextIndex < pending.length) {
        const index = nextIndex;
        nextIndex += 1;
        const item = pending[index];
        if (!item) return;
        try {
          const bytes = typeof item.data === "function" ? await item.data() : item.data;
          await this.uploadFile(orgId, bytes, {
            ...baseRequestOptions,
            idempotencyKey: item.idempotencyKey,
            profile: item.profile,
            filename: item.filename,
            declaredContentType: item.declaredContentType,
            contentSha256: item.contentSha256,
          });
          uploaded += 1;
        } catch (error) {
          failed += 1;
          failures.push({ idempotencyKey: item.idempotencyKey, error });
        }
        reportProgress();
      }
    });

    await Promise.all(workers);
    return { uploaded, skipped, failed, durationMs: Date.now() - startedAt, failures };
  }

  /** Create a client S3 bucket for an environment. */
  createBucket(
    envId: string,
    request: CreateEnvironmentBucketRequest,
    options?: RequestOptions,
  ): Promise<EnvironmentBucket> {
    return this.request<EnvironmentBucket>("POST", envBucketsPath(envId), request, options);
  }

  /** List client S3 buckets for an environment. */
  listBuckets(envId: string, options?: RequestOptions): Promise<ListEnvironmentBucketsResponse> {
    return this.request<ListEnvironmentBucketsResponse>("GET", envBucketsPath(envId), undefined, options);
  }

  /** Get a client S3 bucket. */
  getBucket(envId: string, bucketId: string, options?: RequestOptions): Promise<EnvironmentBucket> {
    return this.request<EnvironmentBucket>("GET", envBucketPath(envId, bucketId), undefined, options);
  }

  /** Retire a client S3 bucket. */
  async deleteBucket(envId: string, bucketId: string, options?: RequestOptions): Promise<void> {
    await this.request<void>("DELETE", envBucketPath(envId, bucketId), undefined, options);
  }

  /** Update client S3 bucket versioning settings. */
  updateBucketVersioning(
    envId: string,
    bucketId: string,
    request: UpdateEnvironmentBucketVersioningRequest,
    options?: RequestOptions,
  ): Promise<EnvironmentBucket> {
    return this.request<EnvironmentBucket>("PUT", `${envBucketPath(envId, bucketId)}/versioning`, request, options);
  }

  /** List object versions in a client S3 bucket. */
  listBucketVersions(
    envId: string,
    bucketId: string,
    query: ListBucketVersionsQuery = {},
    options?: RequestOptions,
  ): Promise<BucketObjectVersionPage> {
    const qs = buildQuery([
      ["prefix", query.prefix],
      ["keyMarker", query.keyMarker],
      ["versionIdMarker", query.versionIdMarker],
      ["limit", query.limit !== undefined ? String(query.limit) : undefined],
    ]);
    return this.request<BucketObjectVersionPage>(
      "GET",
      `${envBucketPath(envId, bucketId)}/versions${qs}`,
      undefined,
      options,
    );
  }

  /** Restore a historical object version in a client S3 bucket. */
  restoreBucketObject(
    envId: string,
    bucketId: string,
    request: RestoreBucketObjectRequest,
    options?: RequestOptions,
  ): Promise<BucketObjectRestoreResult> {
    return this.request<BucketObjectRestoreResult>(
      "POST",
      `${envBucketPath(envId, bucketId)}/restore`,
      request,
      options,
    );
  }

  /** List credentials for a client S3 bucket. */
  listBucketCredentials(
    envId: string,
    bucketId: string,
    options?: RequestOptions,
  ): Promise<ListBucketCredentialsResponse> {
    return this.request<ListBucketCredentialsResponse>(
      "GET",
      `${envBucketPath(envId, bucketId)}/credentials`,
      undefined,
      options,
    );
  }

  /** Issue an access key credential for a client S3 bucket. Secret key is returned once. */
  issueBucketCredential(envId: string, bucketId: string, options?: RequestOptions): Promise<IssuedBucketCredential> {
    return this.request<IssuedBucketCredential>(
      "POST",
      `${envBucketPath(envId, bucketId)}/credentials`,
      undefined,
      options,
    );
  }

  /** Revoke a client S3 bucket credential. */
  async revokeBucketCredential(
    envId: string,
    bucketId: string,
    credentialId: string,
    options?: RequestOptions,
  ): Promise<void> {
    await this.request<void>(
      "DELETE",
      `${envBucketPath(envId, bucketId)}/credentials/${encodeURIComponent(credentialId)}`,
      undefined,
      options,
    );
  }
}

function orgPath(orgId: string): string {
  return `/files/organisations/${encodeURIComponent(orgId)}`;
}

function orgFilePath(orgId: string, fileId: string): string {
  return `${orgPath(orgId)}/files/${encodeURIComponent(fileId)}`;
}

function envBucketsPath(envId: string): string {
  return `/files/environments/${encodeURIComponent(envId)}/buckets`;
}

function envBucketPath(envId: string, bucketId: string): string {
  return `${envBucketsPath(envId)}/${encodeURIComponent(bucketId)}`;
}

function buildQuery(entries: ReadonlyArray<readonly [string, string | undefined]>): string {
  const params = new URLSearchParams();
  for (const [key, value] of entries) {
    if (value !== undefined && value !== "") {
      params.set(key, value);
    }
  }
  const encoded = params.toString();
  return encoded ? `?${encoded}` : "";
}

function stripUploadOptions(options: AppFileUploadOptions | AppFileReplaceContentOptions): RequestOptions {
  return {
    signal: options.signal,
    idempotencyKey: options.idempotencyKey,
    owningUserUuid: options.owningUserUuid,
    metadata: options.metadata,
  };
}

function stripBulkOptions(options: BulkImportFilesOptions): RequestOptions {
  return {
    signal: options.signal,
    owningUserUuid: options.owningUserUuid,
    metadata: options.metadata,
  };
}

/** Maximum keys accepted by a single lookup-idempotency request. */
export const MAX_IDEMPOTENCY_LOOKUP_KEYS = 500;
/** Default parallel uploads used by bulkImportFiles. */
export const DEFAULT_BULK_IMPORT_CONCURRENCY = 4;
/** Multi-tenant private files, signed download grants, package-bounded quotas, and client S3 buckets. */
export class AppFilesClient {
    constructor(request, downloadAuthenticated, downloadPublic) {
        this.request = request;
        this.downloadAuthenticated = downloadAuthenticated;
        this.downloadPublic = downloadPublic;
    }
    /** Upload a private file for an organisation. Supports idempotencyKey and contentSha256 headers. */
    uploadFile(orgId, content, options = {}) {
        const query = buildQuery([
            ["profile", options.profile],
            ["filename", options.filename],
            ["declaredContentType", options.declaredContentType],
        ]);
        const headers = {};
        if (options.contentSha256)
            headers["X-Content-SHA256"] = options.contentSha256;
        return this.request("POST", `${orgPath(orgId)}/files${query}`, content, stripUploadOptions(options), Object.keys(headers).length > 0 ? headers : undefined);
    }
    /** Replace an existing private file's content. */
    replaceFileContent(orgId, fileId, content, options = {}) {
        const query = buildQuery([
            ["filename", options.filename],
            ["declaredContentType", options.declaredContentType],
        ]);
        const headers = {};
        if (options.contentSha256)
            headers["X-Content-SHA256"] = options.contentSha256;
        return this.request("PUT", `${orgFilePath(orgId, fileId)}/content${query}`, content, stripUploadOptions(options), Object.keys(headers).length > 0 ? headers : undefined);
    }
    /** List private files for an organisation. */
    listFiles(orgId, query = {}, options) {
        const qs = buildQuery([
            ["profile", query.profile],
            ["limit", query.limit !== undefined ? String(query.limit) : undefined],
            ["offset", query.offset !== undefined ? String(query.offset) : undefined],
        ]);
        return this.request("GET", `${orgPath(orgId)}/files${qs}`, undefined, options);
    }
    /** Get private file metadata. */
    getFile(orgId, fileId, options) {
        return this.request("GET", orgFilePath(orgId, fileId), undefined, options);
    }
    /** Create a short-lived signed download grant for a file. */
    createDownloadGrant(orgId, fileId, request, options) {
        return this.request("POST", `${orgFilePath(orgId, fileId)}/grants`, request, options);
    }
    /** Download file bytes using a signed grant token (no bearer token required). */
    downloadFile(grantToken, query = {}, options) {
        const qs = buildQuery([
            ["organisationId", query.organisationId],
            ["environmentId", query.environmentId],
        ]);
        return this.downloadPublic(`/files/downloads/${encodeURIComponent(grantToken)}${qs}`, options);
    }
    /** Delete a private file. */
    async deleteFile(orgId, fileId, options) {
        await this.request("DELETE", orgFilePath(orgId, fileId), undefined, options);
    }
    /** Get organisation storage usage and package limits (includes packageMaxBytes and packageMaxFiles). */
    getFileUsage(orgId, options) {
        return this.request("GET", `${orgPath(orgId)}/usage`, undefined, options);
    }
    /** Set organisation storage quota within package bounds. */
    setFileQuota(orgId, request, options) {
        return this.request("PUT", `${orgPath(orgId)}/quota`, request, options);
    }
    /** Export organisation files as a deterministic tar.gz archive. */
    exportOrganisationFiles(orgId, options) {
        return this.downloadAuthenticated(`${orgPath(orgId)}/export`, options);
    }
    /** Lookup active files by idempotency keys (max 500 keys per request). */
    lookupIdempotencyKeys(orgId, keys, options) {
        if (keys.length > MAX_IDEMPOTENCY_LOOKUP_KEYS) {
            throw new Error(`custd: lookupIdempotencyKeys accepts at most ${MAX_IDEMPOTENCY_LOOKUP_KEYS} keys per call`);
        }
        const body = { keys };
        return this.request("POST", `${orgPath(orgId)}/files/lookup-idempotency`, body, options);
    }
    /**
     * Resumable bulk upload helper. Chunks `lookupIdempotencyKeys` at max 500 keys, skips files
     * that already exist (or repeat an earlier key in the batch), and uploads the remainder with
     * bounded concurrency (default 4).
     */
    async bulkImportFiles(orgId, items, options = {}) {
        const startedAt = Date.now();
        const failures = [];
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
        const existingKeys = new Set();
        for (let i = 0; i < uniqueKeys.length; i += MAX_IDEMPOTENCY_LOOKUP_KEYS) {
            const chunk = uniqueKeys.slice(i, i + MAX_IDEMPOTENCY_LOOKUP_KEYS);
            const response = await this.lookupIdempotencyKeys(orgId, chunk, baseRequestOptions);
            for (const match of response.matches ?? []) {
                existingKeys.add(match.idempotencyKey);
            }
        }
        const pending = [];
        const queuedKeys = new Set();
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
        if (skipped > 0)
            reportProgress();
        let nextIndex = 0;
        const workerCount = Math.min(concurrency, pending.length);
        const workers = Array.from({ length: workerCount }, async () => {
            while (nextIndex < pending.length) {
                const index = nextIndex;
                nextIndex += 1;
                const item = pending[index];
                if (!item)
                    return;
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
                }
                catch (error) {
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
    createBucket(envId, request, options) {
        return this.request("POST", envBucketsPath(envId), request, options);
    }
    /** List client S3 buckets for an environment. */
    listBuckets(envId, options) {
        return this.request("GET", envBucketsPath(envId), undefined, options);
    }
    /** Get a client S3 bucket. */
    getBucket(envId, bucketId, options) {
        return this.request("GET", envBucketPath(envId, bucketId), undefined, options);
    }
    /** Retire a client S3 bucket. */
    async deleteBucket(envId, bucketId, options) {
        await this.request("DELETE", envBucketPath(envId, bucketId), undefined, options);
    }
    /** Update client S3 bucket versioning settings. */
    updateBucketVersioning(envId, bucketId, request, options) {
        return this.request("PUT", `${envBucketPath(envId, bucketId)}/versioning`, request, options);
    }
    /** List object versions in a client S3 bucket. */
    listBucketVersions(envId, bucketId, query = {}, options) {
        const qs = buildQuery([
            ["prefix", query.prefix],
            ["keyMarker", query.keyMarker],
            ["versionIdMarker", query.versionIdMarker],
            ["limit", query.limit !== undefined ? String(query.limit) : undefined],
        ]);
        return this.request("GET", `${envBucketPath(envId, bucketId)}/versions${qs}`, undefined, options);
    }
    /** Restore a historical object version in a client S3 bucket. */
    restoreBucketObject(envId, bucketId, request, options) {
        return this.request("POST", `${envBucketPath(envId, bucketId)}/restore`, request, options);
    }
    /** List credentials for a client S3 bucket. */
    listBucketCredentials(envId, bucketId, options) {
        return this.request("GET", `${envBucketPath(envId, bucketId)}/credentials`, undefined, options);
    }
    /** Issue an access key credential for a client S3 bucket. Secret key is returned once. */
    issueBucketCredential(envId, bucketId, options) {
        return this.request("POST", `${envBucketPath(envId, bucketId)}/credentials`, undefined, options);
    }
    /** Revoke a client S3 bucket credential. */
    async revokeBucketCredential(envId, bucketId, credentialId, options) {
        await this.request("DELETE", `${envBucketPath(envId, bucketId)}/credentials/${encodeURIComponent(credentialId)}`, undefined, options);
    }
}
function orgPath(orgId) {
    return `/files/organisations/${encodeURIComponent(orgId)}`;
}
function orgFilePath(orgId, fileId) {
    return `${orgPath(orgId)}/files/${encodeURIComponent(fileId)}`;
}
function envBucketsPath(envId) {
    return `/files/environments/${encodeURIComponent(envId)}/buckets`;
}
function envBucketPath(envId, bucketId) {
    return `${envBucketsPath(envId)}/${encodeURIComponent(bucketId)}`;
}
function buildQuery(entries) {
    const params = new URLSearchParams();
    for (const [key, value] of entries) {
        if (value !== undefined && value !== "") {
            params.set(key, value);
        }
    }
    const encoded = params.toString();
    return encoded ? `?${encoded}` : "";
}
function stripUploadOptions(options) {
    return {
        signal: options.signal,
        idempotencyKey: options.idempotencyKey,
        owningUserUuid: options.owningUserUuid,
        metadata: options.metadata,
    };
}
function stripBulkOptions(options) {
    return {
        signal: options.signal,
        owningUserUuid: options.owningUserUuid,
        metadata: options.metadata,
    };
}

import { AppFilesCalls } from "./app-files-calls.js";
import { MAX_IDEMPOTENCY_LOOKUP_KEYS } from "./app-files-checks.js";
import { apiPath } from "./request.js";
/** Default parallel uploads used by bulkImportFiles. */
export const DEFAULT_BULK_IMPORT_CONCURRENCY = 4;
/** Multi-tenant private files, signed download grants, package-bounded quotas, and client S3 buckets. */
export class AppFilesClient extends AppFilesCalls {
    constructor(request, respond, respondPublic) {
        super(request, respond);
        this.respondPublic = respondPublic;
    }
    /** Upload a private file for an organisation. Supports idempotencyKey and contentSha256 headers. */
    uploadFile(orgId, content, options = {}) {
        const { profile, filename, declaredContentType, contentSha256, ...requestOptions } = options;
        return this.request("POST", apiPath("/files/organisations/{orgId}/files", { orgId }, { profile, filename, declaredContentType }), content, requestOptions, contentSha256 ? { "X-Content-SHA256": contentSha256 } : undefined);
    }
    /** Replace an existing private file's content. */
    replaceFileContent(orgId, fileId, content, options = {}) {
        const { filename, declaredContentType, contentSha256, ...requestOptions } = options;
        return this.request("PUT", apiPath("/files/organisations/{orgId}/files/{fileId}/content", { orgId, fileId }, { filename, declaredContentType }), content, requestOptions, contentSha256 ? { "X-Content-SHA256": contentSha256 } : undefined);
    }
    /** Download file bytes using a signed grant token (no bearer token required). */
    async downloadFile(grantToken, query = {}, options) {
        const path = apiPath("/files/downloads/{grantToken}", { grantToken }, query);
        const response = await this.respondPublic("GET", path, undefined, options);
        return new Uint8Array(await response.arrayBuffer());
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
        const { signal, owningUserUuid, metadata } = options;
        const baseRequestOptions = { signal, owningUserUuid, metadata };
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
}

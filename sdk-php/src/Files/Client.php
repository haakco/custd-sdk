<?php

declare(strict_types=1);

namespace HaakCo\Custd\Files;

use HaakCo\Custd\Admin\ApiHttp;
use HaakCo\Custd\Admin\Http;

/**
 * Client for Custd Files API (/api/v1/files): private organisation files, signed download grants,
 * package-bounded storage quotas, resumable bulk imports, and client-facing S3 buckets.
 */
final class Client
{
    public const MAX_IDEMPOTENCY_LOOKUP_KEYS = 500;

    private readonly ApiHttp $http;

    /** @param string|callable():string $token Bearer token, or a provider run per request. */
    public function __construct(string $baseUrl, string|callable $token, ?callable $transport = null)
    {
        $this->http = new ApiHttp($baseUrl, $token, $transport);
    }

    /** Upload a private file with optional idempotency key and SHA-256 integrity header. */
    public function uploadFile(string $orgId, string $bytes, ?UploadFileOptions $options = null): FileRecord
    {
        $headers = [];
        if ($options?->contentSha256 !== null && $options->contentSha256 !== '') {
            $headers['X-Content-SHA256'] = $options->contentSha256;
        }
        $query = [
            'profile' => $options?->profile,
            'filename' => $options?->filename,
            'declaredContentType' => $options?->declaredContentType,
        ];

        return FileRecord::fromPayload($this->http->rawObject(
            'POST',
            self::orgPath($orgId) . '/files',
            $query,
            $bytes,
            'application/octet-stream',
            $options?->idempotencyKey,
            $headers,
        ));
    }

    /** Replace an existing private file's content. */
    public function replaceFileContent(
        string $orgId,
        string $fileId,
        string $bytes,
        ?ReplaceFileContentOptions $options = null,
    ): FileRecord {
        $headers = [];
        if ($options?->contentSha256 !== null && $options->contentSha256 !== '') {
            $headers['X-Content-SHA256'] = $options->contentSha256;
        }
        $query = [
            'filename' => $options?->filename,
            'declaredContentType' => $options?->declaredContentType,
        ];

        return FileRecord::fromPayload($this->http->rawObject(
            'PUT',
            self::orgPath($orgId) . '/files/' . rawurlencode($fileId) . '/content',
            $query,
            $bytes,
            'application/octet-stream',
            null,
            $headers,
        ));
    }

    /** List private files for an organisation. */
    public function listFiles(string $orgId, ?ListFilesQuery $query = null): FileListResponse
    {
        return FileListResponse::fromPayload($this->http->object(
            'GET',
            self::orgPath($orgId) . '/files',
            $query !== null ? $query->toQuery() : [],
        ));
    }

    /** Get metadata for one private file. */
    public function getFile(string $orgId, string $fileId): FileRecord
    {
        return FileRecord::fromPayload($this->http->object(
            'GET',
            self::orgPath($orgId) . '/files/' . rawurlencode($fileId),
        ));
    }

    /** Create a short-lived signed download grant for a file. */
    public function createDownloadGrant(
        string $orgId,
        string $fileId,
        CreateDownloadGrantRequest $request,
    ): DownloadGrant {
        return DownloadGrant::fromPayload($this->http->object(
            'POST',
            self::orgPath($orgId) . '/files/' . rawurlencode($fileId) . '/grants',
            [],
            $request->serialise(),
        ));
    }

    /** Download a file using a signed grant token (sends no bearer token). */
    public function downloadFile(
        string $grantToken,
        ?string $organisationId = null,
        ?string $environmentId = null,
    ): FileDownload {
        $result = $this->http->exchangeAnonymous(
            'GET',
            '/api/v1/files/downloads/' . rawurlencode($grantToken),
            [
                'organisationId' => $organisationId,
                'environmentId' => $environmentId,
            ],
        );
        Http::successBody($result);

        return new FileDownload(
            $result['body'],
            $result['headers']['content-type'] ?? '',
            $result['status'],
            $result['headers'],
        );
    }

    /** Delete a private file. */
    public function deleteFile(string $orgId, string $fileId): void
    {
        $this->http->none('DELETE', self::orgPath($orgId) . '/files/' . rawurlencode($fileId));
    }

    /** Read organisation storage usage, active quota, and package-bounded ceilings. */
    public function getFileUsage(string $orgId): FileUsage
    {
        return FileUsage::fromPayload($this->http->object('GET', self::orgPath($orgId) . '/usage'));
    }

    /** Set organisation storage quota within package bounds. */
    public function setFileQuota(string $orgId, SetFileQuotaRequest $request): FileUsage
    {
        return FileUsage::fromPayload($this->http->object(
            'PUT',
            self::orgPath($orgId) . '/quota',
            [],
            $request->serialise(),
        ));
    }

    /** Export organisation files as a deterministic tar.gz archive. */
    public function exportOrganisationFiles(string $orgId): FileDownload
    {
        $result = $this->http->exchange('GET', self::orgPath($orgId) . '/export', null, []);
        Http::successBody($result);

        return new FileDownload(
            $result['body'],
            $result['headers']['content-type'] ?? '',
            $result['status'],
            $result['headers'],
        );
    }

    /** Look up active files matching up to 500 idempotency keys. */
    public function lookupIdempotencyKeys(
        string $orgId,
        LookupIdempotencyKeysRequest $request,
    ): LookupIdempotencyKeysResponse {
        return LookupIdempotencyKeysResponse::fromPayload($this->http->object(
            'POST',
            self::orgPath($orgId) . '/files/lookup-idempotency',
            [],
            $request->serialise(),
        ));
    }

    /**
     * Resumable bulk file importer. Chunks idempotency key lookups in batches of at most 500,
     * skips items that already exist, uploads missing items, and records per-item failures.
     *
     * @param list<BulkImportFileItem> $items
     */
    public function bulkImportFiles(string $orgId, array $items): BulkImportResult
    {
        if ($items === []) {
            return new BulkImportResult([], [], []);
        }

        $keys = [];
        foreach ($items as $item) {
            $keys[] = $item->idempotencyKey;
        }

        /** @var array<string, IdempotencyFileMatch> $existing */
        $existing = [];
        foreach (array_chunk(array_values(array_unique($keys)), self::MAX_IDEMPOTENCY_LOOKUP_KEYS) as $chunk) {
            $lookup = $this->lookupIdempotencyKeys($orgId, new LookupIdempotencyKeysRequest($chunk));
            foreach ($lookup->matches as $match) {
                $existing[$match->idempotencyKey] = $match;
            }
        }

        $uploaded = [];
        $skipped = [];
        $failed = [];
        foreach ($items as $item) {
            if (isset($existing[$item->idempotencyKey])) {
                $skipped[] = $existing[$item->idempotencyKey];
                continue;
            }
            try {
                $record = $this->uploadFile(
                    $orgId,
                    $item->bytes,
                    new UploadFileOptions(
                        $item->profile,
                        $item->filename,
                        $item->declaredContentType,
                        $item->idempotencyKey,
                        $item->contentSha256,
                    ),
                );
                $uploaded[] = $record;
                $existing[$item->idempotencyKey] = new IdempotencyFileMatch($item->idempotencyKey, $record);
            } catch (\Throwable $error) {
                $failed[] = new BulkImportFileFailure($item->idempotencyKey, $error->getMessage());
            }
        }

        return new BulkImportResult($uploaded, $skipped, $failed);
    }

    /** Create a client-facing S3 bucket for an environment. */
    public function createBucket(string $envId, CreateBucketRequest $request): BucketResponse
    {
        return BucketResponse::fromPayload($this->http->object(
            'POST',
            self::bucketsPath($envId),
            [],
            $request->serialise(),
        ));
    }

    /** List client-facing S3 buckets for an environment. */
    public function listBuckets(string $envId): BucketListResponse
    {
        return BucketListResponse::fromPayload($this->http->object('GET', self::bucketsPath($envId)));
    }

    /** Get one client-facing S3 bucket. */
    public function getBucket(string $envId, string $bucketId): BucketResponse
    {
        return BucketResponse::fromPayload($this->http->object('GET', self::bucketPath($envId, $bucketId)));
    }

    /** Retire a client-facing S3 bucket. */
    public function deleteBucket(string $envId, string $bucketId): void
    {
        $this->http->none('DELETE', self::bucketPath($envId, $bucketId));
    }

    /** Update versioning settings on a client-facing S3 bucket. */
    public function updateBucketVersioning(
        string $envId,
        string $bucketId,
        UpdateBucketVersioningRequest $request,
    ): BucketResponse {
        return BucketResponse::fromPayload($this->http->object(
            'PUT',
            self::bucketPath($envId, $bucketId) . '/versioning',
            [],
            $request->serialise(),
        ));
    }

    /** List object versions in a client-facing S3 bucket. */
    public function listBucketVersions(
        string $envId,
        string $bucketId,
        ?BucketVersionQuery $query = null,
    ): BucketObjectVersionPage {
        return BucketObjectVersionPage::fromPayload($this->http->object(
            'GET',
            self::bucketPath($envId, $bucketId) . '/versions',
            $query !== null ? $query->toQuery() : [],
        ));
    }

    /** Restore a historical object version in a client-facing S3 bucket. */
    public function restoreBucketObject(
        string $envId,
        string $bucketId,
        RestoreBucketObjectRequest $request,
    ): BucketObjectRestoreResult {
        return BucketObjectRestoreResult::fromPayload($this->http->object(
            'POST',
            self::bucketPath($envId, $bucketId) . '/restore',
            [],
            $request->serialise(),
        ));
    }

    /** List credentials for a client-facing S3 bucket. */
    public function listBucketCredentials(string $envId, string $bucketId): BucketCredentialListResponse
    {
        return BucketCredentialListResponse::fromPayload($this->http->object(
            'GET',
            self::bucketPath($envId, $bucketId) . '/credentials',
        ));
    }

    /** Issue a new access key credential for a client-facing S3 bucket. */
    public function issueBucketCredential(string $envId, string $bucketId): IssuedBucketCredential
    {
        return IssuedBucketCredential::fromPayload($this->http->object(
            'POST',
            self::bucketPath($envId, $bucketId) . '/credentials',
        ));
    }

    /** Revoke an access key credential for a client-facing S3 bucket. */
    public function revokeBucketCredential(string $envId, string $bucketId, string $credentialId): void
    {
        $this->http->none(
            'DELETE',
            self::bucketPath($envId, $bucketId) . '/credentials/' . rawurlencode($credentialId),
        );
    }

    private static function orgPath(string $orgId): string
    {
        return '/api/v1/files/organisations/' . rawurlencode($orgId);
    }

    private static function bucketsPath(string $envId): string
    {
        return '/api/v1/files/environments/' . rawurlencode($envId) . '/buckets';
    }

    private static function bucketPath(string $envId, string $bucketId): string
    {
        return self::bucketsPath($envId) . '/' . rawurlencode($bucketId);
    }
}

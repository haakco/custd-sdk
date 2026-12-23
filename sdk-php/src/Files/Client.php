<?php

declare(strict_types=1);

namespace HaakCo\Custd\Files;

use HaakCo\Custd\Admin\ApiClient;
use HaakCo\Custd\Admin\Http;

/**
 * Client for Custd Files API (/api/v1/files): private organisation files, signed download grants,
 * package-bounded storage quotas, resumable bulk imports, and client-facing S3 buckets.
 */
final class Client
{
    use ApiClient;
    use ClientOperations;

    public const MAX_IDEMPOTENCY_LOOKUP_KEYS = 500;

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

    private static function orgPath(string $orgId): string
    {
        return '/api/v1/files/organisations/' . rawurlencode($orgId);
    }
}

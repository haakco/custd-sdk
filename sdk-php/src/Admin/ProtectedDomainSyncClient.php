<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin;

use HaakCo\Custd\Admin\ProtectedDomain\ProtectedDomainExport;
use HaakCo\Custd\Fields;

/**
 * ProtectedDomainSyncClient keeps another product's copy of the protected names in step with Custd. Its
 * machine credential needs `protected_domains.read` to export and `protected_domains.write` to change.
 */
final class ProtectedDomainSyncClient
{
    use ApiClient;
    use ProtectedDomainSyncClientOperations;

    private const PATH = '/api/v1/protected-domains';

    /**
     * Read the whole protected list. Pass the last export's etag: null means it is unchanged (304) and the
     * caller's copy still holds. Treat an export with no names as a failed pull.
     */
    public function exportProtectedDomains(?string $etag = null): ?ProtectedDomainExport
    {
        $path = self::PATH . '/export';
        $headers = $etag === null || $etag === '' ? [] : ['If-None-Match' => $etag];
        $answer = $this->http->exchange('GET', $path, null, $headers);
        $body = Http::successBody($answer);
        if ($answer['status'] === 304) {
            return null;
        }

        return ProtectedDomainExport::fromPayload(
            Fields::jsonObject(json_decode($body ?? 'null', false, flags: JSON_THROW_ON_ERROR), "GET {$path} response"),
            $answer['headers']['etag'] ?? null,
        );
    }
}

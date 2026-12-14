<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin;

use HaakCo\Custd\Admin\ProtectedDomain\ProtectedDomain;
use HaakCo\Custd\Admin\ProtectedDomain\ProtectedDomainExport;
use HaakCo\Custd\Admin\ProtectedDomain\ProtectedDomainSyncAddRequest;
use HaakCo\Custd\Admin\ProtectedDomain\ProtectedDomainSyncRemoveRequest;
use HaakCo\Custd\Fields;

/**
 * ProtectedDomainSyncClient keeps another product's copy of the protected names in step with Custd. Its
 * machine credential needs `protected_domains.read` to export and `protected_domains.write` to change.
 */
final class ProtectedDomainSyncClient
{
    private const PATH = '/api/v1/protected-domains';

    private readonly ApiHttp $http;

    /** @param string|callable():string $token Bearer token, or a provider run per request. */
    public function __construct(string $baseUrl, string|callable $token, ?callable $transport = null)
    {
        $this->http = new ApiHttp($baseUrl, $token, $transport);
    }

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

    /**
     * Protect a name. Repeating it returns the existing name.
     */
    public function addProtectedDomain(ProtectedDomainSyncAddRequest $request): ProtectedDomain
    {
        return ProtectedDomain::fromPayload($this->http->object('POST', self::PATH, [], $request->serialise()));
    }

    /**
     * Stop protecting a name staff added. ProtectedDomainProblemCode::NOT_FOUND means it is already removed and
     * ProtectedDomainProblemCode::RANKING that only the ranking protects it.
     */
    public function removeProtectedDomain(string $name, ProtectedDomainSyncRemoveRequest $request): void
    {
        $this->http->none('DELETE', self::PATH . '/' . rawurlencode($name), [], $request->serialise());
    }
}

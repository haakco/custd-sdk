<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin;

use HaakCo\Custd\Problem;

/**
 * ErrorIssueClient lists and reads the error issues captured for the tenant's sites and moves them between
 * states.
 */
final class ErrorIssueClient
{
    use ApiClient;
    use ErrorIssueClientOperations;

    /**
     * Download the raw JSON or CSV payload of a completed error issue export.
     */
    public function downloadExport(string $exportUuid, ?string $companySlug = null): string
    {
        $path = ApiHttp::withQuery('/api/v1/error-issues/exports/' . rawurlencode($exportUuid) . '/download', ['companySlug' => $companySlug]);
        $resp = $this->http->exchange('GET', $path, null, []);
        if ($resp['status'] >= 200 && $resp['status'] < 300) {
            return $resp['body'];
        }
        $problem = Problem::parse($resp['body']);
        if ($problem !== null) {
            throw new AdminProblemException($resp['status'], $problem);
        }
        throw new \RuntimeException("custd: error issue export download failed (HTTP {$resp['status']})");
    }
}

<?php

declare(strict_types=1);

namespace HaakCo\Custd\Ingest;

use HaakCo\Custd\Admin\ApiHttp;

/**
 * OperationsClient operates the tenant's stored events on ingest-api: reprocessing, monitoring,
 * data-path diagnostics, the expired-row cleanup and integrity check, and scoped generated-data
 * cleanup plans and jobs. The credential names the tenant, except that ingest-api reads a system
 * administrator's cleanup-job tenant only from X-Custd-Effective-Company: the cleanup-job calls
 * send the client's acting company there, and no other ingest call does.
 */
final class OperationsClient
{
    use OperationsClientOperations;

    private readonly ApiHttp $http;

    /**
     * @param string|callable():string $token Bearer token, or a provider run per request.
     * @param string|null $actingCompanySlug The company a system administrator's cleanup jobs act for; null uses the credential's own.
     */
    public function __construct(
        string $baseUrl,
        string|callable $token,
        ?callable $transport = null,
        private readonly ?string $actingCompanySlug = null,
    ) {
        $this->http = new ApiHttp($baseUrl, $token, $transport);
    }

    private function actingCompany(): ?string
    {
        return $this->actingCompanySlug;
    }
}

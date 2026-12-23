<?php

declare(strict_types=1);

namespace HaakCo\Custd\Storefront;

use HaakCo\Custd\Admin\ApiHttp;

/**
 * Buyer and seller operations on a credential-scoped storefront. Platform staff act for the acting company,
 * which every call that takes one names in the companySlug query.
 */
final class Client
{
    use ClientOperations;

    private readonly ApiHttp $http;

    /**
     * @param string|callable():string $token Storefront bearer token, or a provider run per request.
     * @param string|null $actingCompanySlug The company platform staff act for; null uses the credential's own.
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

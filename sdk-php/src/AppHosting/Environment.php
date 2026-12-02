<?php

declare(strict_types=1);

namespace HaakCo\Custd\AppHosting;

/** One company's project environment, which every app hosting call addresses. */
final readonly class Environment
{
    public function __construct(
        public string $companySlug,
        public string $projectEnvironmentUuid,
    ) {
    }

    public function path(): string
    {
        $company = trim($this->companySlug);
        $environment = trim($this->projectEnvironmentUuid);
        if ($company === '' || $environment === '') {
            throw new \InvalidArgumentException('custd: app hosting needs a company slug and a project environment UUID');
        }

        return '/api/v1/app-hosting/companies/'.rawurlencode($company).'/environments/'.rawurlencode($environment);
    }
}

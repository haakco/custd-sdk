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
}

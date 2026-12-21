<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\Site;

final readonly class SiteAppEnvironmentLinkRequest
{
    public function __construct(
        public ?string $environmentId,
    ) {
    }

    /** @return array{environmentId: string|null} */
    public function serialise(): array
    {
        return ['environmentId' => $this->environmentId];
    }
}

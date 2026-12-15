<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\DomainRelease;

/**
 * Releases every holding `companySlug` has of the exact `name`; names under it are not released. `reason`
 * (1 to 512 characters) is shown to the holder in its activity.
 */
final readonly class DomainReleaseRequest
{
    public function __construct(
        public string $name,
        public string $companySlug,
        public string $reason,
    ) {
    }

    /** @return array<string, string> */
    public function serialise(): array
    {
        return [
            'name' => $this->name,
            'companySlug' => $this->companySlug,
            'reason' => $this->reason,
        ];
    }
}

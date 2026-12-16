<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\ProtectedDomain;

/** Allows one company to use one protected name. */
final readonly class ProtectedDomainExceptionRequest
{
    public function __construct(
        public string $companySlug,
        public string $name,
        public string $reason,
    ) {
    }

    /** @return array<string, string> */
    public function serialise(): array
    {
        return [
            'companySlug' => $this->companySlug,
            'name' => $this->name,
            'reason' => $this->reason,
        ];
    }
}

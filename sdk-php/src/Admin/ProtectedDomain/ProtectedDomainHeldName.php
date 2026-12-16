<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\ProtectedDomain;

use HaakCo\Custd\Fields;

/** A company name in use that `protectedBy` now covers. `surface` is a ProtectedDomainSurface. */
final readonly class ProtectedDomainHeldName
{
    public function __construct(
        public string $companySlug,
        public string $companyName,
        public string $surface,
        public string $name,
        public string $protectedBy,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'companySlug'),
            Fields::string($payload, 'companyName'),
            Fields::string($payload, 'surface'),
            Fields::string($payload, 'name'),
            Fields::string($payload, 'protectedBy'),
        );
    }
}

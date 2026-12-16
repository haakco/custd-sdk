<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\ProtectedDomain;

use HaakCo\Custd\Fields;

/** One protected name. `source` is a ProtectedDomainSource; `reason` is empty for a ranking name. */
final readonly class ProtectedDomain
{
    public function __construct(
        public string $protectedDomainUuid,
        public string $name,
        public string $source,
        public string $reason,
        public string $createdAt,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'protectedDomainUuid'),
            Fields::string($payload, 'name'),
            Fields::string($payload, 'source'),
            Fields::string($payload, 'reason'),
            Fields::string($payload, 'createdAt'),
        );
    }
}

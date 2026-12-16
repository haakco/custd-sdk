<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\ProtectedDomain;

use HaakCo\Custd\Fields;

/** A company allowed to use a protected name. This is a record, not a throwable. */
final readonly class ProtectedDomainException
{
    public function __construct(
        public string $exceptionUuid,
        public string $companySlug,
        public string $companyName,
        public string $name,
        public string $reason,
        public string $createdAt,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'exceptionUuid'),
            Fields::string($payload, 'companySlug'),
            Fields::string($payload, 'companyName'),
            Fields::string($payload, 'name'),
            Fields::string($payload, 'reason'),
            Fields::string($payload, 'createdAt'),
        );
    }
}

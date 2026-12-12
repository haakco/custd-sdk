<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\CompanyRole;

use HaakCo\Custd\Fields;

/** Superuser is a person who holds the platform superuser role. */
final readonly class Superuser
{
    public function __construct(
        public string $userUuid,
        public string $email,
        public string $since,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'userUuid'),
            Fields::string($payload, 'email'),
            Fields::string($payload, 'since'),
        );
    }
}

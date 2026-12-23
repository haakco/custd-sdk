<?php

declare(strict_types=1);

namespace HaakCo\Custd\Support;

use HaakCo\Custd\Fields;

/** One person who can get ticket emails and whether they do. */
final readonly class TicketEmailStaffMember
{
    public function __construct(
        public string $userUuid,
        public string $name,
        public string $email,
        public bool $enabled,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'userUuid'),
            Fields::string($payload, 'name'),
            Fields::string($payload, 'email'),
            Fields::boolean($payload, 'enabled'),
        );
    }
}

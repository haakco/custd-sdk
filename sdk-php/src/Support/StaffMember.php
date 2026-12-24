<?php

declare(strict_types=1);

namespace HaakCo\Custd\Support;

use HaakCo\Custd\Fields;

/** One person a ticket can be assigned to. */
final readonly class StaffMember
{
    public function __construct(
        public string $userUuid,
        public string $name,
        public bool $isYou,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'userUuid'),
            Fields::string($payload, 'name'),
            Fields::boolean($payload, 'isYou'),
        );
    }
}

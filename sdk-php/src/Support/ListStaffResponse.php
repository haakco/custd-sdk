<?php

declare(strict_types=1);

namespace HaakCo\Custd\Support;

use HaakCo\Custd\Fields;

/** Everyone in the company who can reply to tickets. */
final readonly class ListStaffResponse
{
    /** @param list<StaffMember> $items */
    public function __construct(
        public array $items,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            array_map(StaffMember::fromPayload(...), Fields::objects($payload, 'items')),
        );
    }
}

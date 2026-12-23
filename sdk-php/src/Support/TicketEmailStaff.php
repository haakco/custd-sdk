<?php

declare(strict_types=1);

namespace HaakCo\Custd\Support;

use HaakCo\Custd\Fields;

/** Everyone in the company who can get ticket emails. */
final readonly class TicketEmailStaff
{
    /** @param list<TicketEmailStaffMember> $items */
    public function __construct(
        public array $items,
        public bool $everyoneTurnedOff,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            array_map(TicketEmailStaffMember::fromPayload(...), Fields::objects($payload, 'items')),
            Fields::boolean($payload, 'everyoneTurnedOff'),
        );
    }
}

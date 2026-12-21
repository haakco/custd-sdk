<?php

declare(strict_types=1);

namespace HaakCo\Custd\Support;

use HaakCo\Custd\Fields;

/** Result of opening held mail for a mailbox source. */
final readonly class OpenHeldMailResponse
{
    /** @param list<StaffTicket> $tickets */
    public function __construct(
        public int $openedCount,
        public array $tickets = [],
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::integer($payload, 'openedCount'),
            array_map(StaffTicket::fromPayload(...), Fields::optionalObjects($payload, 'tickets') ?? []),
        );
    }
}

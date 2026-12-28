<?php

declare(strict_types=1);

namespace HaakCo\Custd\Support;

use HaakCo\Custd\Fields;

/** Result of opening held mail for a mailbox source. */
final readonly class OpenHeldMailResponse
{
    /**
     * @param list<StaffTicket> $tickets
     * @param int $failedCount Every held email that did not become a ticket.
     * @param list<HeldMailFailure> $failures
     */
    public function __construct(
        public int $openedCount,
        public array $tickets,
        public int $failedCount,
        public array $failures,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::integer($payload, 'openedCount'),
            array_map(StaffTicket::fromPayload(...), Fields::optionalObjects($payload, 'tickets') ?? []),
            Fields::integer($payload, 'failedCount'),
            array_map(HeldMailFailure::fromPayload(...), Fields::optionalObjects($payload, 'failures') ?? []),
        );
    }
}

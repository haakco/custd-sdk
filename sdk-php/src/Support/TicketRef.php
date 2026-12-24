<?php

declare(strict_types=1);

namespace HaakCo\Custd\Support;

use HaakCo\Custd\Fields;

/** Another ticket of the same customer. */
final readonly class TicketRef
{
    public function __construct(
        public string $ticketUuid,
        public int $number,
        public string $subject,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'ticketUuid'),
            Fields::integer($payload, 'number'),
            Fields::string($payload, 'subject'),
        );
    }
}

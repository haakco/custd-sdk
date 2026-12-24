<?php

declare(strict_types=1);

namespace HaakCo\Custd\Support;

use HaakCo\Custd\Fields;

/** Another member of staff who has the ticket open. */
final readonly class TicketViewer
{
    public function __construct(
        public string $staffUserUuid,
        public string $seenAt,
        public ?string $name = null,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'staffUserUuid'),
            Fields::string($payload, 'seenAt'),
            Fields::optionalString($payload, 'name'),
        );
    }
}

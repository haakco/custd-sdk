<?php

declare(strict_types=1);

namespace HaakCo\Custd\ErrorTracking;

use HaakCo\Custd\Fields;

/** Custd's acceptance of one mobile error report. */
final readonly class MobileErrorReceipt
{
    public function __construct(
        public string $eventId,
        public bool $accepted,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'eventId'),
            Fields::boolean($payload, 'accepted'),
        );
    }
}

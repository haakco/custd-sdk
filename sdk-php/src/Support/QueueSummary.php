<?php

declare(strict_types=1);

namespace HaakCo\Custd\Support;

use HaakCo\Custd\Fields;

/** The company's open tickets, counted for the caller. */
final readonly class QueueSummary
{
    public function __construct(
        public int $waiting,
        public int $mine,
        public int $unassigned,
        public int $unread,
        public int $snoozed = 0,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::integer($payload, 'waiting'),
            Fields::integer($payload, 'mine'),
            Fields::integer($payload, 'unassigned'),
            Fields::integer($payload, 'unread'),
            Fields::optionalInteger($payload, 'snoozed') ?? 0,
        );
    }
}

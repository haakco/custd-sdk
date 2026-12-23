<?php

declare(strict_types=1);

namespace HaakCo\Custd\Support;

use HaakCo\Custd\Fields;

/** Today's use (UTC day) of the desk's busiest environment for each counter. */
final readonly class DeskUsage
{
    public function __construct(
        public string $day,
        public int $ticketsOpened,
        public int $messagesCount,
        public int $emailsSent,
        public int $attachmentBytes,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'day'),
            Fields::integer($payload, 'ticketsOpened'),
            Fields::integer($payload, 'messagesCount'),
            Fields::integer($payload, 'emailsSent'),
            Fields::integer($payload, 'attachmentBytes'),
        );
    }
}

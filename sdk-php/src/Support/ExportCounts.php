<?php

declare(strict_types=1);

namespace HaakCo\Custd\Support;

use HaakCo\Custd\Fields;

/** Item counts recorded inside a support export archive manifest. */
final readonly class ExportCounts
{
    public function __construct(
        public int $tickets,
        public int $messages,
        public int $events,
        public int $requesters,
        public int $accounts,
        public int $files,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::integer($payload, 'tickets'),
            Fields::integer($payload, 'messages'),
            Fields::integer($payload, 'events'),
            Fields::integer($payload, 'requesters'),
            Fields::integer($payload, 'accounts'),
            Fields::integer($payload, 'files'),
        );
    }
}

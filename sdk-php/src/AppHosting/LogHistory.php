<?php

declare(strict_types=1);

namespace HaakCo\Custd\AppHosting;

use HaakCo\Custd\Fields;

/** Retained server container output for one window. */
final readonly class LogHistory
{
    /** @param list<LogEntry> $entries */
    public function __construct(
        public string $start,
        public string $end,
        public array $entries,
        public int $excludedEntries,
        public bool $readable,
        public bool $truncated,
        public ?string $detail = null,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'start'),
            Fields::string($payload, 'end'),
            array_map(LogEntry::fromPayload(...), Fields::optionalObjects($payload, 'entries') ?? []),
            Fields::integer($payload, 'excludedEntries'),
            Fields::boolean($payload, 'readable'),
            Fields::boolean($payload, 'truncated'),
            Fields::optionalString($payload, 'detail'),
        );
    }
}

<?php

declare(strict_types=1);

namespace HaakCo\Custd\AppHosting;

use HaakCo\Custd\Fields;

/** The app's recent container output. readable is false, with a detail, when it cannot be read yet. */
final readonly class Logs
{
    /** @param list<LogEntry> $entries */
    public function __construct(
        public array $entries,
        public bool $readable,
        public ?string $detail = null,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            array_map(LogEntry::fromPayload(...), Fields::optionalObjects($payload, 'entries') ?? []),
            Fields::boolean($payload, 'readable'),
            Fields::optionalString($payload, 'detail'),
        );
    }
}

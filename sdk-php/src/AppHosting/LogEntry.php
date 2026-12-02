<?php

declare(strict_types=1);

namespace HaakCo\Custd\AppHosting;

use HaakCo\Custd\Fields;

/** One container's recent lines. */
final readonly class LogEntry
{
    /** @param list<string> $lines */
    public function __construct(
        public string $container,
        public array $lines,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(Fields::string($payload, 'container'), Fields::optionalStrings($payload, 'lines') ?? []);
    }
}

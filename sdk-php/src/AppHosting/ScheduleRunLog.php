<?php

declare(strict_types=1);

namespace HaakCo\Custd\AppHosting;

use HaakCo\Custd\Fields;

/** Container output of one scheduled job run. */
final readonly class ScheduleRunLog
{
    public function __construct(
        public string $source,
        public string $output,
        public string $name,
        public ?string $detail = null,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'source'),
            Fields::string($payload, 'output'),
            Fields::string($payload, 'name'),
            Fields::optionalString($payload, 'detail'),
        );
    }
}

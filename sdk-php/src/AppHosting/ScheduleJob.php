<?php

declare(strict_types=1);

namespace HaakCo\Custd\AppHosting;

use HaakCo\Custd\Fields;

/** Current state of one declared scheduled job. */
final readonly class ScheduleJob
{
    public function __construct(
        public string $key,
        public string $name,
        public string $schedule,
        public string $timezone,
        public string $concurrencyPolicy,
        public int $activeRuns,
        public bool $suspended,
        public ?string $lastScheduledAt = null,
        public ?string $lastSucceededAt = null,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'key'),
            Fields::string($payload, 'name'),
            Fields::string($payload, 'schedule'),
            Fields::string($payload, 'timezone'),
            Fields::string($payload, 'concurrencyPolicy'),
            Fields::integer($payload, 'activeRuns'),
            Fields::boolean($payload, 'suspended'),
            Fields::optionalString($payload, 'lastScheduledAt'),
            Fields::optionalString($payload, 'lastSucceededAt'),
        );
    }
}

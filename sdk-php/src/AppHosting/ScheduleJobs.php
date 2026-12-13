<?php

declare(strict_types=1);

namespace HaakCo\Custd\AppHosting;

use HaakCo\Custd\Fields;

/** Declared scheduled jobs and recent runs. source is cluster or unavailable. */
final readonly class ScheduleJobs
{
    /**
     * @param list<ScheduleJob> $jobs
     * @param list<ScheduleRun> $runs
     */
    public function __construct(
        public string $source,
        public array $jobs,
        public array $runs,
        public ?string $detail = null,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'source'),
            array_map(ScheduleJob::fromPayload(...), Fields::optionalObjects($payload, 'jobs') ?? []),
            array_map(ScheduleRun::fromPayload(...), Fields::optionalObjects($payload, 'runs') ?? []),
            Fields::optionalString($payload, 'detail'),
        );
    }
}

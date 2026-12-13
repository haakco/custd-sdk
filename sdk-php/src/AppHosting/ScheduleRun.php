<?php

declare(strict_types=1);

namespace HaakCo\Custd\AppHosting;

use HaakCo\Custd\Fields;

/** One recent scheduled or manual job run. */
final readonly class ScheduleRun
{
    public function __construct(
        public string $name,
        public string $kind,
        public string $status,
        public ?string $command = null,
        public ?int $durationSeconds = null,
        public ?string $finishedAt = null,
        public ?string $image = null,
        public ?string $message = null,
        public ?string $observedAt = null,
        public ?string $processKey = null,
        public ?string $reason = null,
        public ?string $release = null,
        public ?string $retryOf = null,
        public ?string $revision = null,
        public ?string $scheduledAt = null,
        public ?string $startedAt = null,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'name'),
            Fields::string($payload, 'kind'),
            Fields::string($payload, 'status'),
            Fields::optionalString($payload, 'command'),
            Fields::optionalInteger($payload, 'durationSeconds'),
            Fields::optionalString($payload, 'finishedAt'),
            Fields::optionalString($payload, 'image'),
            Fields::optionalString($payload, 'message'),
            Fields::optionalString($payload, 'observedAt'),
            Fields::optionalString($payload, 'processKey'),
            Fields::optionalString($payload, 'reason'),
            Fields::optionalString($payload, 'release'),
            Fields::optionalString($payload, 'retryOf'),
            Fields::optionalString($payload, 'revision'),
            Fields::optionalString($payload, 'scheduledAt'),
            Fields::optionalString($payload, 'startedAt'),
        );
    }
}

<?php

declare(strict_types=1);

namespace HaakCo\Custd\AppHosting;

use HaakCo\Custd\Fields;

/** Accepted immediate schedule run token and run name. */
final readonly class ScheduleRunAccepted
{
    public function __construct(
        public string $scheduleKey,
        public string $runToken,
        public string $runName,
        public string $message,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'scheduleKey'),
            Fields::string($payload, 'runToken'),
            Fields::string($payload, 'runName'),
            Fields::string($payload, 'message'),
        );
    }
}

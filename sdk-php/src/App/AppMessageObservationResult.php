<?php

declare(strict_types=1);

namespace HaakCo\Custd\App;

use HaakCo\Custd\Fields;

/** outcome is created, merged, already_observed, conflict, suppressed or invalid. */
final readonly class AppMessageObservationResult
{
    public function __construct(
        public string $recordKey,
        public string $outcome,
        public ?string $messageUuid,
        public ?string $errorCode,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'recordKey'),
            Fields::string($payload, 'outcome'),
            Fields::optionalString($payload, 'messageUuid'),
            Fields::optionalString($payload, 'errorCode'),
        );
    }
}

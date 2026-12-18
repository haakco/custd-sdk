<?php

declare(strict_types=1);

namespace HaakCo\Custd\Files;

use HaakCo\Custd\Fields;

/** Observed usage snapshot for a client-facing S3 bucket. */
final readonly class BucketUsage
{
    public function __construct(
        public ?int $observedBytes,
        public ?int $observedObjectCount,
        public ?string $observedAt,
        public bool $stale,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::optionalInteger($payload, 'observedBytes'),
            Fields::optionalInteger($payload, 'observedObjectCount'),
            Fields::optionalString($payload, 'observedAt'),
            Fields::boolean($payload, 'stale'),
        );
    }
}

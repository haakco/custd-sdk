<?php

declare(strict_types=1);

namespace HaakCo\Custd\Files;

use HaakCo\Custd\Fields;

/** S3 connection coordinates for a client-facing bucket. */
final readonly class BucketConnection
{
    public function __construct(
        public string $endpoint,
        public string $bucket,
        public string $region,
        public bool $pathStyle,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'endpoint'),
            Fields::string($payload, 'bucket'),
            Fields::string($payload, 'region'),
            Fields::boolean($payload, 'pathStyle'),
        );
    }
}

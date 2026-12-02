<?php

declare(strict_types=1);

namespace HaakCo\Custd\AppHosting;

use HaakCo\Custd\Fields;

/** The environment's database and bucket, without credentials. */
final readonly class ResourceStatus
{
    /**
     * @param list<DatabaseStatus> $databases
     * @param list<BucketStatus> $buckets
     */
    public function __construct(
        public array $databases,
        public array $buckets,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            array_map(DatabaseStatus::fromPayload(...), Fields::optionalObjects($payload, 'databases') ?? []),
            array_map(BucketStatus::fromPayload(...), Fields::optionalObjects($payload, 'buckets') ?? []),
        );
    }
}

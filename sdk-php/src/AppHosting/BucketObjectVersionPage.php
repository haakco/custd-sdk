<?php

declare(strict_types=1);

namespace HaakCo\Custd\AppHosting;

use HaakCo\Custd\Fields;

/** A page of object versions in the environment's bucket. */
final readonly class BucketObjectVersionPage
{
    /** @param list<BucketObjectVersion> $versions */
    public function __construct(
        public array $versions,
        public bool $truncated,
        public ?string $nextKeyMarker = null,
        public ?string $nextVersionIdMarker = null,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            array_map(BucketObjectVersion::fromPayload(...), Fields::optionalObjects($payload, 'versions') ?? []),
            Fields::boolean($payload, 'truncated'),
            Fields::optionalString($payload, 'nextKeyMarker'),
            Fields::optionalString($payload, 'nextVersionIdMarker'),
        );
    }
}

<?php

declare(strict_types=1);

namespace HaakCo\Custd\Files;

/** Optional query filters for listing object versions in a bucket. */
final readonly class BucketVersionQuery
{
    public function __construct(
        public ?string $prefix = null,
        public ?string $keyMarker = null,
        public ?string $versionIdMarker = null,
        public ?int $limit = null,
    ) {
    }
}

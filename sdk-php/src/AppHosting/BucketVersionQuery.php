<?php

declare(strict_types=1);

namespace HaakCo\Custd\AppHosting;

/** Filter and pagination parameters for listing bucket object versions. */
final readonly class BucketVersionQuery
{
    public function __construct(
        public ?string $prefix = null,
        public ?string $keyMarker = null,
        public ?string $versionIdMarker = null,
        public ?int $limit = null,
    ) {
        if ($limit !== null && $limit < 0) {
            throw new \InvalidArgumentException('custd: app hosting bucket version limit must be positive');
        }
    }
}

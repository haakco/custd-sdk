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
    }

    /** @return array<string, string|int|null> */
    public function parameters(): array
    {
        if ($this->limit !== null && $this->limit < 0) {
            throw new \InvalidArgumentException('custd: app hosting bucket version limit must be positive');
        }

        return [
            'prefix' => $this->prefix !== null && $this->prefix !== '' ? $this->prefix : null,
            'keyMarker' => $this->keyMarker !== null && $this->keyMarker !== '' ? $this->keyMarker : null,
            'versionIdMarker' => $this->versionIdMarker !== null && $this->versionIdMarker !== '' ? $this->versionIdMarker : null,
            'limit' => $this->limit !== null && $this->limit > 0 ? $this->limit : null,
        ];
    }
}

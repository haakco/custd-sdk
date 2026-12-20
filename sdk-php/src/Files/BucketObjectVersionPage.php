<?php

declare(strict_types=1);

namespace HaakCo\Custd\Files;

use HaakCo\Custd\Fields;

/** One page of object versions returned for a client-facing bucket. */
final readonly class BucketObjectVersionPage
{
    /**
     * @param list<BucketObjectVersion> $versions
     */
    public function __construct(
        public array $versions,
        public bool $truncated,
        public ?string $nextKeyMarker = null,
        public ?string $nextVersionIdMarker = null,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        $versions = [];
        foreach (Fields::objects($payload, 'versions') as $row) {
            $versions[] = BucketObjectVersion::fromPayload($row);
        }

        return new self(
            $versions,
            Fields::boolean($payload, 'truncated'),
            Fields::optionalString($payload, 'nextKeyMarker'),
            Fields::optionalString($payload, 'nextVersionIdMarker'),
        );
    }
}

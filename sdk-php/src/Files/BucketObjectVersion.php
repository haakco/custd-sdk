<?php

declare(strict_types=1);

namespace HaakCo\Custd\Files;

use HaakCo\Custd\Fields;

/** One object version or delete marker stored in a client-facing bucket. */
final readonly class BucketObjectVersion
{
    public function __construct(
        public string $key,
        public string $versionId,
        public bool $isLatest,
        public bool $isDeleteMarker,
        public int $size,
        public ?string $etag = null,
        public ?string $lastModified = null,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'key'),
            Fields::string($payload, 'versionId'),
            Fields::boolean($payload, 'isLatest'),
            Fields::boolean($payload, 'isDeleteMarker'),
            Fields::integer($payload, 'size'),
            Fields::optionalString($payload, 'etag'),
            Fields::optionalString($payload, 'lastModified'),
        );
    }
}

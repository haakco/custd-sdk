<?php

declare(strict_types=1);

namespace HaakCo\Custd\Files;

use HaakCo\Custd\Fields;

/** Result of restoring a historical object version in a bucket. */
final readonly class BucketObjectRestoreResult
{
    public function __construct(
        public string $key,
        public string $sourceVersionId,
        public string $restoredAt,
        public ?string $restoredVersionId = null,
        public ?string $etag = null,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'key'),
            Fields::string($payload, 'sourceVersionId'),
            Fields::string($payload, 'restoredAt'),
            Fields::optionalString($payload, 'restoredVersionId'),
            Fields::optionalString($payload, 'etag'),
        );
    }
}

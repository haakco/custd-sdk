<?php

declare(strict_types=1);

namespace HaakCo\Custd\AppHosting;

use HaakCo\Custd\Fields;

/** Result of restoring a prior bucket object version as the current object. */
final readonly class BucketObjectRestore
{
    public function __construct(
        public string $key,
        public string $sourceVersionId,
        public ?string $restoredVersionId = null,
        public ?string $etag = null,
        public ?string $restoredAt = null,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'key'),
            Fields::string($payload, 'sourceVersionId'),
            Fields::optionalString($payload, 'restoredVersionId'),
            Fields::optionalString($payload, 'etag'),
            Fields::optionalString($payload, 'restoredAt'),
        );
    }
}

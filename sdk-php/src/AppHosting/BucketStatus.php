<?php

declare(strict_types=1);

namespace HaakCo\Custd\AppHosting;

use HaakCo\Custd\Fields;

/** One bucket's state and usage. It carries no access key. */
final readonly class BucketStatus
{
    public function __construct(
        public string $name,
        public string $status,
        public int $capacityBytes,
        public bool $usageStale,
        public ?int $usedBytes = null,
        public ?string $statusMessage = null,
        public ?BucketVersioningStatus $versioning = null,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        $versioning = Fields::optionalObject($payload, 'versioning');

        return new self(
            Fields::string($payload, 'name'),
            Fields::string($payload, 'status'),
            Fields::integer($payload, 'capacityBytes'),
            Fields::boolean($payload, 'usageStale'),
            Fields::optionalInteger($payload, 'usedBytes'),
            Fields::optionalString($payload, 'statusMessage'),
            $versioning === null ? null : BucketVersioningStatus::fromPayload($versioning),
        );
    }
}

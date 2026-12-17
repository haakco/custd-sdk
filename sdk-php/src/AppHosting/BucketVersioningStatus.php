<?php

declare(strict_types=1);

namespace HaakCo\Custd\AppHosting;

use HaakCo\Custd\Fields;

/** One bucket's declared and applied object versioning state. */
final readonly class BucketVersioningStatus
{
    public function __construct(
        public string $mode,
        public string $state,
        public ?int $noncurrentRetentionDays = null,
        public ?string $appliedMode = null,
        public ?int $appliedRetentionDays = null,
        public ?string $appliedAt = null,
        public ?string $error = null,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'mode'),
            Fields::string($payload, 'state'),
            Fields::optionalInteger($payload, 'noncurrentRetentionDays'),
            Fields::optionalString($payload, 'appliedMode'),
            Fields::optionalInteger($payload, 'appliedRetentionDays'),
            Fields::optionalString($payload, 'appliedAt'),
            Fields::optionalString($payload, 'error'),
        );
    }
}

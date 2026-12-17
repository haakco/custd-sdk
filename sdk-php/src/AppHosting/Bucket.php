<?php

declare(strict_types=1);

namespace HaakCo\Custd\AppHosting;

use HaakCo\Custd\Fields;

/** The environment's private bucket, sized in GiB, with optional object versioning and retention. */
final readonly class Bucket
{
    public function __construct(
        public int $packageGib,
        public ?string $versioning = null,
        public ?int $noncurrentRetentionDays = null,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::integer($payload, 'packageGib'),
            Fields::optionalString($payload, 'versioning'),
            Fields::optionalInteger($payload, 'noncurrentRetentionDays'),
        );
    }

    /** @return array<string, mixed> */
    public function serialise(): array
    {
        $payload = ['packageGib' => $this->packageGib];
        if ($this->versioning !== null && trim($this->versioning) !== '') {
            $payload['versioning'] = trim($this->versioning);
        }
        if ($this->noncurrentRetentionDays !== null) {
            $payload['noncurrentRetentionDays'] = $this->noncurrentRetentionDays;
        }

        return $payload;
    }
}

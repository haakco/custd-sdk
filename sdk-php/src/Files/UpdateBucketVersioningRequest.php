<?php

declare(strict_types=1);

namespace HaakCo\Custd\Files;

/** Request payload to update versioning settings on a client-facing S3 bucket. */
final readonly class UpdateBucketVersioningRequest
{
    public function __construct(
        public string $versioning,
        public ?int $noncurrentRetentionDays = null,
    ) {
    }

    /** @return array<string, mixed> */
    public function serialise(): array
    {
        $payload = ['versioning' => $this->versioning];
        if ($this->noncurrentRetentionDays !== null) {
            $payload['noncurrentRetentionDays'] = $this->noncurrentRetentionDays;
        }

        return $payload;
    }
}

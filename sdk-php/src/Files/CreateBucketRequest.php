<?php

declare(strict_types=1);

namespace HaakCo\Custd\Files;

/** Request payload to create a client-facing S3 bucket. */
final readonly class CreateBucketRequest
{
    public function __construct(
        public string $name,
        public ?string $encryption = null,
        public ?int $maximumBytes = null,
        public ?string $versioning = null,
        public ?int $noncurrentRetentionDays = null,
    ) {
    }

    /** @return array<string, mixed> */
    public function serialise(): array
    {
        $payload = ['name' => $this->name];
        if ($this->encryption !== null) {
            $payload['encryption'] = $this->encryption;
        }
        if ($this->maximumBytes !== null) {
            $payload['maximumBytes'] = $this->maximumBytes;
        }
        if ($this->versioning !== null) {
            $payload['versioning'] = $this->versioning;
        }
        if ($this->noncurrentRetentionDays !== null) {
            $payload['noncurrentRetentionDays'] = $this->noncurrentRetentionDays;
        }

        return $payload;
    }
}

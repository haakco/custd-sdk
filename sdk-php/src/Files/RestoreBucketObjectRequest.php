<?php

declare(strict_types=1);

namespace HaakCo\Custd\Files;

/** Request payload to restore a historical object version in a bucket. */
final readonly class RestoreBucketObjectRequest
{
    public function __construct(
        public string $key,
        public string $versionId,
        public bool $confirm,
    ) {
    }

    /** @return array<string, mixed> */
    public function serialise(): array
    {
        return [
            'key' => $this->key,
            'versionId' => $this->versionId,
            'confirm' => $this->confirm,
        ];
    }
}

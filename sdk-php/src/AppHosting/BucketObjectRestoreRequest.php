<?php

declare(strict_types=1);

namespace HaakCo\Custd\AppHosting;

/** Request to restore a prior version of a bucket object. confirm must be true. */
final readonly class BucketObjectRestoreRequest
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
        $key = trim($this->key);
        if ($key === '') {
            throw new \InvalidArgumentException('custd: app hosting bucket object restore needs a key');
        }
        $versionId = trim($this->versionId);
        if ($versionId === '') {
            throw new \InvalidArgumentException('custd: app hosting bucket object restore needs a version id');
        }

        return [
            'key' => $key,
            'versionId' => $versionId,
            'confirm' => $this->confirm,
        ];
    }
}

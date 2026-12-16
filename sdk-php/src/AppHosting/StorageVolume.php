<?php

declare(strict_types=1);

namespace HaakCo\Custd\AppHosting;

use HaakCo\Custd\Fields;

/** One managed NVMe-backed persistent storage volume mounted into the app container. */
final readonly class StorageVolume
{
    public function __construct(
        public string $key,
        public string $mountPath,
        public int $sizeMib,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'key'),
            Fields::string($payload, 'mountPath'),
            Fields::integer($payload, 'sizeMib'),
        );
    }

    /** @return array<string, mixed> */
    public function serialise(): array
    {
        return [
            'key' => $this->key,
            'mountPath' => $this->mountPath,
            'sizeMib' => $this->sizeMib,
        ];
    }
}

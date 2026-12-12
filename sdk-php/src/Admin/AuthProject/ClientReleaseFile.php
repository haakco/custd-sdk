<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\AuthProject;

use HaakCo\Custd\Fields;

/**
 * ClientReleaseFile is one downloadable artifact of a client release, addressed by its operating
 * system and architecture. sha256 is the lowercase hex digest of the bytes the upload must carry;
 * bytes whose size or digest differ from the manifest are refused.
 */
final readonly class ClientReleaseFile
{
    public function __construct(
        public string $os,
        public string $arch,
        public string $name,
        public string $sha256,
        public int $size,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'os'),
            Fields::string($payload, 'arch'),
            Fields::string($payload, 'name'),
            Fields::string($payload, 'sha256'),
            Fields::integer($payload, 'size'),
        );
    }

    /** @return array{os: string, arch: string, name: string, sha256: string, size: int} */
    public function serialise(): array
    {
        return [
            'os' => $this->os,
            'arch' => $this->arch,
            'name' => $this->name,
            'sha256' => $this->sha256,
            'size' => $this->size,
        ];
    }
}

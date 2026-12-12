<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\AuthProject;

use HaakCo\Custd\Fields;

/** ClientReleaseUploadedFile is the receipt for one stored client-release file. */
final readonly class ClientReleaseUploadedFile
{
    public function __construct(
        public string $os,
        public string $arch,
        public string $name,
        public string $sha256,
        public int $size,
    ) {
    }

    public static function fromPayload(mixed $payload): self
    {
        $object = Fields::jsonObject($payload, 'client release file');

        return new self(
            Fields::string($object, 'os'),
            Fields::string($object, 'arch'),
            Fields::string($object, 'name'),
            Fields::string($object, 'sha256'),
            Fields::integer($object, 'size'),
        );
    }
}

<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\AuthProject;

use HaakCo\Custd\Fields;

/** ClientReleaseManifest is the whole stored contract of one client release; schema versions its shape. */
final readonly class ClientReleaseManifest
{
    /** @param list<ClientReleaseFile> $files */
    public function __construct(
        public int $schema,
        public string $releaseId,
        public string $releaseVersion,
        public string $createdAt,
        public array $files,
        public ?string $minimumVersion = null,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::integer($payload, 'schema'),
            Fields::string($payload, 'releaseId'),
            Fields::string($payload, 'releaseVersion'),
            Fields::string($payload, 'createdAt'),
            array_map(ClientReleaseFile::fromPayload(...), Fields::objects($payload, 'files')),
            Fields::optionalString($payload, 'minimumVersion'),
        );
    }
}

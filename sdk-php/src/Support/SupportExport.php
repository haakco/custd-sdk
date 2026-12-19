<?php

declare(strict_types=1);

namespace HaakCo\Custd\Support;

use HaakCo\Custd\Fields;

/** Full-desk export archive and its build status. */
final readonly class SupportExport
{
    public function __construct(
        public string $exportUuid,
        public string $deskUuid,
        public string $status,
        public string $createdAt,
        public string $expiresAt,
        public ?ExportManifest $manifest = null,
        public ?string $error = null,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        $rawManifest = Fields::optionalObject($payload, 'manifest');

        return new self(
            Fields::string($payload, 'exportUuid'),
            Fields::string($payload, 'deskUuid'),
            Fields::string($payload, 'status'),
            Fields::string($payload, 'createdAt'),
            Fields::string($payload, 'expiresAt'),
            $rawManifest !== null ? ExportManifest::fromPayload($rawManifest) : null,
            Fields::optionalString($payload, 'error'),
        );
    }
}

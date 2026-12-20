<?php

declare(strict_types=1);

namespace HaakCo\Custd\Files;

use HaakCo\Custd\Fields;

/** Organisation file storage usage, active quota, and package-bounded ceilings. */
final readonly class FileUsage
{
    public function __construct(
        public string $companyId,
        public string $environmentId,
        public string $organisationId,
        public int $usedBytes,
        public int $fileCount,
        public int $maxBytes,
        public int $maxFiles,
        public int $packageMaxBytes,
        public int $packageMaxFiles,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'companyId'),
            Fields::string($payload, 'environmentId'),
            Fields::string($payload, 'organisationId'),
            Fields::integer($payload, 'usedBytes'),
            Fields::integer($payload, 'fileCount'),
            Fields::integer($payload, 'maxBytes'),
            Fields::integer($payload, 'maxFiles'),
            Fields::integer($payload, 'packageMaxBytes'),
            Fields::integer($payload, 'packageMaxFiles'),
        );
    }
}

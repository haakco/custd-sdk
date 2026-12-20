<?php

declare(strict_types=1);

namespace HaakCo\Custd\Files;

use HaakCo\Custd\Fields;

/** Private file record metadata returned by files-api. */
final readonly class FileRecord
{
    public function __construct(
        public string $fileId,
        public string $companyId,
        public string $projectId,
        public string $environmentId,
        public string $organisationId,
        public string $profile,
        public string $originalFilename,
        public string $declaredContentType,
        public string $detectedContentType,
        public int $byteSize,
        public string $sha256Hex,
        public string $currentVersionId,
        public string $createdBySubject,
        public string $createdAt,
        public string $updatedAt,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'fileId'),
            Fields::string($payload, 'companyId'),
            Fields::string($payload, 'projectId'),
            Fields::string($payload, 'environmentId'),
            Fields::string($payload, 'organisationId'),
            Fields::string($payload, 'profile'),
            Fields::string($payload, 'originalFilename'),
            Fields::string($payload, 'declaredContentType'),
            Fields::string($payload, 'detectedContentType'),
            Fields::integer($payload, 'byteSize'),
            Fields::string($payload, 'sha256Hex'),
            Fields::string($payload, 'currentVersionId'),
            Fields::string($payload, 'createdBySubject'),
            Fields::string($payload, 'createdAt'),
            Fields::string($payload, 'updatedAt'),
        );
    }
}

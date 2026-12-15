<?php

declare(strict_types=1);

namespace HaakCo\Custd\AppHosting;

use HaakCo\Custd\Fields;

/** One export of the app's database: a dump the owner downloads before expiresAt. id is what a download names. */
final readonly class DatabaseExport
{
    public function __construct(
        public string $id,
        public string $status,
        public string $format,
        public string $restoreTool,
        public bool $downloadable,
        public ?string $requestedAt = null,
        public ?string $completedAt = null,
        public ?string $expiresAt = null,
        public ?int $sizeBytes = null,
        public ?string $failureReason = null,
        public ?string $sourceLabel = null,
        public ?string $capturedAt = null,
        public bool $restorable = false,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'id'),
            Fields::string($payload, 'status'),
            Fields::string($payload, 'format'),
            Fields::string($payload, 'restoreTool'),
            Fields::boolean($payload, 'downloadable'),
            Fields::optionalString($payload, 'requestedAt'),
            Fields::optionalString($payload, 'completedAt'),
            Fields::optionalString($payload, 'expiresAt'),
            Fields::optionalInteger($payload, 'sizeBytes'),
            Fields::optionalString($payload, 'failureReason'),
            Fields::optionalString($payload, 'sourceLabel'),
            Fields::optionalString($payload, 'capturedAt'),
            Fields::optionalBoolean($payload, 'restorable') ?? false,
        );
    }
}

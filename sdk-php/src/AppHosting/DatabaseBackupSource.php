<?php

declare(strict_types=1);

namespace HaakCo\Custd\AppHosting;

use HaakCo\Custd\Fields;

/** One retained native backup capture of the app's database that may be prepared as a restorable export. */
final readonly class DatabaseBackupSource
{
    public function __construct(
        public string $id,
        public string $label,
        public string $format,
        public string $restoreTool,
        public string $scopeLabel,
        public ?string $capturedAt = null,
        public ?string $expiresAt = null,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'id'),
            Fields::string($payload, 'label'),
            Fields::string($payload, 'format'),
            Fields::string($payload, 'restoreTool'),
            Fields::string($payload, 'scopeLabel'),
            Fields::optionalString($payload, 'capturedAt'),
            Fields::optionalString($payload, 'expiresAt'),
        );
    }
}

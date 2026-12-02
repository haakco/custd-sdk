<?php

declare(strict_types=1);

namespace HaakCo\Custd\AppHosting;

use HaakCo\Custd\Fields;

/** A short-lived link to one export file. The link hands over every row of the database: keep it out of logs. */
final readonly class DatabaseExportDownload
{
    public function __construct(
        public string $url,
        public string $fileName,
        public string $restoreTool,
        public ?string $expiresAt = null,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'url'),
            Fields::string($payload, 'fileName'),
            Fields::string($payload, 'restoreTool'),
            Fields::optionalString($payload, 'expiresAt'),
        );
    }
}

<?php

declare(strict_types=1);

namespace HaakCo\Custd\Support;

use HaakCo\Custd\Fields;

/** Short-lived expiring attachment download URL. */
final readonly class DownloadLink
{
    public function __construct(
        public string $url,
        public string $expiresAt,
        public string $attachmentUuid,
        public string $filename,
        public string $contentType,
        public int $sizeBytes,
        public string $disposition,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'url'),
            Fields::string($payload, 'expiresAt'),
            Fields::string($payload, 'attachmentUuid'),
            Fields::string($payload, 'filename'),
            Fields::string($payload, 'contentType'),
            Fields::integer($payload, 'sizeBytes'),
            Fields::string($payload, 'disposition'),
        );
    }
}

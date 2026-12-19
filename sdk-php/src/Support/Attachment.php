<?php

declare(strict_types=1);

namespace HaakCo\Custd\Support;

use HaakCo\Custd\Fields;

/** Metadata for one uploaded support attachment. */
final readonly class Attachment
{
    public function __construct(
        public string $attachmentUuid,
        public string $filename,
        public string $contentType,
        public int $sizeBytes,
        public string $createdAt,
        public ?string $ticketUuid = null,
        public ?string $messageUuid = null,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'attachmentUuid'),
            Fields::string($payload, 'filename'),
            Fields::string($payload, 'contentType'),
            Fields::integer($payload, 'sizeBytes'),
            Fields::string($payload, 'createdAt'),
            Fields::optionalString($payload, 'ticketUuid'),
            Fields::optionalString($payload, 'messageUuid'),
        );
    }
}

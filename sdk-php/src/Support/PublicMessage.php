<?php

declare(strict_types=1);

namespace HaakCo\Custd\Support;

use HaakCo\Custd\Fields;

/** Public ticket message returned to client servers (carries no internal-note field). */
final readonly class PublicMessage
{
    /** @param list<Attachment> $attachments */
    public function __construct(
        public string $messageUuid,
        public string $ticketUuid,
        public int $sequence,
        public string $authorKind,
        public string $authorName,
        public string $sourceSlug,
        public string $text,
        public string $createdAt,
        public ?string $authorExternalId = null,
        public array $attachments = [],
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        $rawAttachments = Fields::optionalObjects($payload, 'attachments') ?? [];

        return new self(
            Fields::string($payload, 'messageUuid'),
            Fields::string($payload, 'ticketUuid'),
            Fields::integer($payload, 'sequence'),
            Fields::string($payload, 'authorKind'),
            Fields::string($payload, 'authorName'),
            Fields::string($payload, 'sourceSlug'),
            Fields::string($payload, 'text'),
            Fields::string($payload, 'createdAt'),
            Fields::optionalString($payload, 'authorExternalId'),
            array_map(Attachment::fromPayload(...), $rawAttachments),
        );
    }
}

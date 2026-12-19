<?php

declare(strict_types=1);

namespace HaakCo\Custd\Support;

use HaakCo\Custd\Fields;

/** Public ticket message returned to client servers (carries no internal-note field). */
final readonly class PublicMessage
{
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
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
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
        );
    }
}

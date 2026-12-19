<?php

declare(strict_types=1);

namespace HaakCo\Custd\Support;

use HaakCo\Custd\Fields;

/** One public reply or private internal note returned to staff. */
final readonly class StaffMessage
{
    public function __construct(
        public string $messageUuid,
        public string $ticketUuid,
        public int $sequence,
        public string $kindSlug,
        public string $authorKind,
        public string $authorName,
        public string $sourceSlug,
        public string $text,
        public string $createdAt,
        public bool $assistantDrafted = false,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'messageUuid'),
            Fields::string($payload, 'ticketUuid'),
            Fields::integer($payload, 'sequence'),
            Fields::string($payload, 'kindSlug'),
            Fields::string($payload, 'authorKind'),
            Fields::string($payload, 'authorName'),
            Fields::string($payload, 'sourceSlug'),
            Fields::string($payload, 'text'),
            Fields::string($payload, 'createdAt'),
            Fields::optionalBoolean($payload, 'assistantDrafted') ?? false,
        );
    }
}

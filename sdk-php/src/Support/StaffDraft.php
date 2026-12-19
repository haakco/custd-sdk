<?php

declare(strict_types=1);

namespace HaakCo\Custd\Support;

use HaakCo\Custd\Fields;

/** Saved reply or internal note draft for the calling staff member. */
final readonly class StaffDraft
{
    public function __construct(
        public string $draftUuid,
        public string $kindSlug,
        public string $text,
        public string $writtenBy,
        public string $updatedAt,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'draftUuid'),
            Fields::string($payload, 'kindSlug'),
            Fields::string($payload, 'text'),
            Fields::string($payload, 'writtenBy'),
            Fields::string($payload, 'updatedAt'),
        );
    }
}

<?php

declare(strict_types=1);

namespace HaakCo\Custd\Support;

use HaakCo\Custd\Fields;

/** A text the team sends often. */
final readonly class SavedReply
{
    public function __construct(
        public string $savedReplyUuid,
        public string $title,
        public string $text,
        public string $updatedAt,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'savedReplyUuid'),
            Fields::string($payload, 'title'),
            Fields::string($payload, 'text'),
            Fields::string($payload, 'updatedAt'),
        );
    }
}

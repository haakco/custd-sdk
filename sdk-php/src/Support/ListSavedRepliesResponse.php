<?php

declare(strict_types=1);

namespace HaakCo\Custd\Support;

use HaakCo\Custd\Fields;

/** A desk's saved replies. */
final readonly class ListSavedRepliesResponse
{
    /** @param list<SavedReply> $savedReplies */
    public function __construct(
        public array $savedReplies,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            array_map(SavedReply::fromPayload(...), Fields::objects($payload, 'savedReplies')),
        );
    }
}

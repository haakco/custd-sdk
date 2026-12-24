<?php

declare(strict_types=1);

namespace HaakCo\Custd\Support;

use HaakCo\Custd\Fields;

/** The tags a ticket has after a change. */
final readonly class TicketTagsResponse
{
    /** @param list<Tag> $tags */
    public function __construct(
        public array $tags,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            array_map(Tag::fromPayload(...), Fields::objects($payload, 'tags')),
        );
    }
}

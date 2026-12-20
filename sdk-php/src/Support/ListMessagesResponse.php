<?php

declare(strict_types=1);

namespace HaakCo\Custd\Support;

use HaakCo\Custd\Fields;

/** Ordered list of public messages on a ticket. */
final readonly class ListMessagesResponse
{
    /** @param list<PublicMessage> $items */
    public function __construct(
        public array $items,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            array_map(PublicMessage::fromPayload(...), Fields::objects($payload, 'items')),
        );
    }
}

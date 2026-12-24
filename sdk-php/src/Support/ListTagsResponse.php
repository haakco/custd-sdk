<?php

declare(strict_types=1);

namespace HaakCo\Custd\Support;

use HaakCo\Custd\Fields;

/** A desk's tags. */
final readonly class ListTagsResponse
{
    /** @param list<DeskTag> $tags */
    public function __construct(
        public array $tags,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            array_map(DeskTag::fromPayload(...), Fields::objects($payload, 'tags')),
        );
    }
}

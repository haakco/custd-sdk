<?php

declare(strict_types=1);

namespace HaakCo\Custd\Support;

use HaakCo\Custd\Fields;

/** One of a desk's tags, with the number of tickets that have it. */
final readonly class DeskTag
{
    public function __construct(
        public string $tagUuid,
        public string $name,
        public int $ticketCount,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'tagUuid'),
            Fields::string($payload, 'name'),
            Fields::integer($payload, 'ticketCount'),
        );
    }
}

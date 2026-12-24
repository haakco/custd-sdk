<?php

declare(strict_types=1);

namespace HaakCo\Custd\Support;

use HaakCo\Custd\Fields;

/** A tag on a ticket. */
final readonly class Tag
{
    public function __construct(
        public string $tagUuid,
        public string $name,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'tagUuid'),
            Fields::string($payload, 'name'),
        );
    }
}

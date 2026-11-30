<?php

declare(strict_types=1);

namespace HaakCo\Custd\App;

use HaakCo\Custd\Fields;

final readonly class AppMessagePeopleResponse
{
    /** @param list<AppMessagePerson> $people names starting with the query first, then by name */
    public function __construct(
        public array $people,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(array_map(AppMessagePerson::fromPayload(...), Fields::objects($payload, 'people')));
    }
}

<?php

declare(strict_types=1);

namespace HaakCo\Custd\App;

use HaakCo\Custd\Fields;

final readonly class AppMessageChatsResponse
{
    /** @param list<AppMessageChat> $chats names starting with the query first, then the most recently active */
    public function __construct(
        public array $chats,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(array_map(AppMessageChat::fromPayload(...), Fields::objects($payload, 'chats')));
    }
}

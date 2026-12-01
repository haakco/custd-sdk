<?php

declare(strict_types=1);

namespace HaakCo\Custd\App;

use HaakCo\Custd\Fields;

final readonly class AppMessageChat
{
    public function __construct(
        public string $conversationUuid,
        public string $displayName,
        public AppMessageChatKind $kind,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'conversationUuid'),
            Fields::string($payload, 'displayName'),
            AppMessageChatKind::from(Fields::string($payload, 'kind')),
        );
    }
}

<?php

declare(strict_types=1);

namespace HaakCo\Custd\App;

use HaakCo\Custd\Fields;

final readonly class AppMessageContextResponse
{
    /**
     * @param list<AppMessage> $messages oldest first
     * @param ?string $beforeCursor pass as before to load older messages
     * @param ?string $afterCursor pass as after to load newer messages
     */
    public function __construct(
        public string $anchorMessageUuid,
        public array $messages,
        public ?string $beforeCursor,
        public ?string $afterCursor,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'anchorMessageUuid'),
            array_map(AppMessage::fromPayload(...), Fields::objects($payload, 'messages')),
            Fields::optionalString($payload, 'beforeCursor'),
            Fields::optionalString($payload, 'afterCursor'),
        );
    }
}

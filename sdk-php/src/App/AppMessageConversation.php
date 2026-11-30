<?php

declare(strict_types=1);

namespace HaakCo\Custd\App;

use HaakCo\Custd\Fields;

/** The merged chat a placed message belongs to, whichever address it was seen under. */
final readonly class AppMessageConversation
{
    public function __construct(
        public string $conversationUuid,
        public string $displayName,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'conversationUuid'),
            Fields::string($payload, 'displayName'),
        );
    }
}

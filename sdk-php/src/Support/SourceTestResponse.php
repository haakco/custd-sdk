<?php

declare(strict_types=1);

namespace HaakCo\Custd\Support;

use HaakCo\Custd\Fields;

/** Receipt returned when a mailbox source test message is queued. */
final readonly class SourceTestResponse
{
    public function __construct(
        public string $messageId,
        public string $sentAt,
        public string $sentTo,
        public string $sourceUuid,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'messageId'),
            Fields::string($payload, 'sentAt'),
            Fields::string($payload, 'sentTo'),
            Fields::string($payload, 'sourceUuid'),
        );
    }
}

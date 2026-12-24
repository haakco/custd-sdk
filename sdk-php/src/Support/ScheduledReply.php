<?php

declare(strict_types=1);

namespace HaakCo\Custd\Support;

use HaakCo\Custd\Fields;

/** A reply that is waiting to be sent. */
final readonly class ScheduledReply
{
    /** @param list<string> $attachmentUuids */
    public function __construct(
        public string $scheduledReplyUuid,
        public string $ticketUuid,
        public string $sendAt,
        public string $text,
        public array $attachmentUuids,
        public bool $resolve,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'scheduledReplyUuid'),
            Fields::string($payload, 'ticketUuid'),
            Fields::string($payload, 'sendAt'),
            Fields::string($payload, 'text'),
            Fields::strings($payload, 'attachmentUuids'),
            Fields::boolean($payload, 'resolve'),
        );
    }
}

<?php

declare(strict_types=1);

namespace HaakCo\Custd\Support;

use HaakCo\Custd\Fields;

/** Summary of a newly opened or idempotently replayed ticket. */
final readonly class OpenTicketResponse
{
    public function __construct(
        public string $ticketUuid,
        public int $number,
        public string $statusSlug,
        public string $subject,
        public string $openedAt,
        public int $lastSequence,
        public ?string $messageUuid = null,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'ticketUuid'),
            Fields::integer($payload, 'number'),
            Fields::string($payload, 'statusSlug'),
            Fields::string($payload, 'subject'),
            Fields::string($payload, 'openedAt'),
            Fields::integer($payload, 'lastSequence'),
            Fields::optionalString($payload, 'messageUuid'),
        );
    }
}

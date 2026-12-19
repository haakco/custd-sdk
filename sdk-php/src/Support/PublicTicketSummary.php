<?php

declare(strict_types=1);

namespace HaakCo\Custd\Support;

use HaakCo\Custd\Fields;

/** Account-scoped ticket summary returned to client servers without staff-only fields. */
final readonly class PublicTicketSummary
{
    public function __construct(
        public string $ticketUuid,
        public int $number,
        public string $statusSlug,
        public string $subject,
        public string $accountId,
        public string $openedAt,
        public string $lastMessageAt,
        public int $lastSequence,
        public int $unreadCount,
        public ?string $resolvedAt = null,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'ticketUuid'),
            Fields::integer($payload, 'number'),
            Fields::string($payload, 'statusSlug'),
            Fields::string($payload, 'subject'),
            Fields::string($payload, 'accountId'),
            Fields::string($payload, 'openedAt'),
            Fields::string($payload, 'lastMessageAt'),
            Fields::integer($payload, 'lastSequence'),
            Fields::integer($payload, 'unreadCount'),
            Fields::optionalString($payload, 'resolvedAt'),
        );
    }
}

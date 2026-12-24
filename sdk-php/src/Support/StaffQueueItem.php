<?php

declare(strict_types=1);

namespace HaakCo\Custd\Support;

use HaakCo\Custd\Fields;

/** One row in the company-wide staff Inbox queue. */
final readonly class StaffQueueItem
{
    public function __construct(
        public StaffTicket $ticket,
        public string $deskName,
        public string $mailboxName,
        public int $unreadCount,
        public bool $hasFailedDelivery = false,
        public bool $colleagueViewing = false,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            StaffTicket::fromPayload(Fields::object($payload, 'ticket')),
            Fields::string($payload, 'deskName'),
            Fields::string($payload, 'mailboxName'),
            Fields::integer($payload, 'unreadCount'),
            Fields::optionalBoolean($payload, 'hasFailedDelivery') ?? false,
            Fields::optionalBoolean($payload, 'colleagueViewing') ?? false,
        );
    }
}

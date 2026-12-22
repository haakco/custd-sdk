<?php

declare(strict_types=1);

namespace HaakCo\Custd\Support;

use HaakCo\Custd\Fields;

/** Full staff representation of a support ticket. */
final readonly class StaffTicket
{
    public function __construct(
        public string $ticketUuid,
        public string $deskUuid,
        public int $number,
        public string $mailboxUuid,
        public string $sourceSlug,
        public string $statusSlug,
        public bool $isInternal,
        public string $openedAt,
        public string $lastMessageAt,
        public int $lastSequence,
        public string $subject,
        public ?string $environmentUuid = null,
        public ?string $appName = null,
        public bool $senderUnverified = false,
        public ?string $accountUuid = null,
        public ?string $accountId = null,
        public ?string $accountName = null,
        public ?string $requesterUuid = null,
        public ?string $requesterName = null,
        public ?string $requesterEmail = null,
        public ?string $assigneeUserUuid = null,
        public ?string $assigneeName = null,
        public ?string $firstStaffReplyAt = null,
        public ?string $resolvedAt = null,
        public ?string $closedAt = null,
        public ?string $waitingSince = null,
        public ?string $remindedAt = null,
        public bool $hasFailedDelivery = false,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'ticketUuid'),
            Fields::string($payload, 'deskUuid'),
            Fields::integer($payload, 'number'),
            Fields::string($payload, 'mailboxUuid'),
            Fields::string($payload, 'sourceSlug'),
            Fields::string($payload, 'statusSlug'),
            Fields::boolean($payload, 'isInternal'),
            Fields::string($payload, 'openedAt'),
            Fields::string($payload, 'lastMessageAt'),
            Fields::integer($payload, 'lastSequence'),
            Fields::string($payload, 'subject'),
            Fields::optionalString($payload, 'environmentUuid'),
            Fields::optionalString($payload, 'appName'),
            Fields::optionalBoolean($payload, 'senderUnverified') ?? false,
            Fields::optionalString($payload, 'accountUuid'),
            Fields::optionalString($payload, 'accountId'),
            Fields::optionalString($payload, 'accountName'),
            Fields::optionalString($payload, 'requesterUuid'),
            Fields::optionalString($payload, 'requesterName'),
            Fields::optionalString($payload, 'requesterEmail'),
            Fields::optionalString($payload, 'assigneeUserUuid'),
            Fields::optionalString($payload, 'assigneeName'),
            Fields::optionalString($payload, 'firstStaffReplyAt'),
            Fields::optionalString($payload, 'resolvedAt'),
            Fields::optionalString($payload, 'closedAt'),
            Fields::optionalString($payload, 'waitingSince'),
            Fields::optionalString($payload, 'remindedAt'),
            Fields::optionalBoolean($payload, 'hasFailedDelivery') ?? false,
        );
    }
}

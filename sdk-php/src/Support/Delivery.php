<?php

declare(strict_types=1);

namespace HaakCo\Custd\Support;

use HaakCo\Custd\Fields;

/** One outbound email delivery status row for a ticket message. */
final readonly class Delivery
{
    public function __construct(
        public string $deliveryUuid,
        public string $ticketUuid,
        public string $messageUuid,
        public string $recipientEmail,
        public string $stateSlug,
        public string $createdAt,
        public ?string $reason = null,
        public ?string $sentAt = null,
        public ?string $failedAt = null,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'deliveryUuid'),
            Fields::string($payload, 'ticketUuid'),
            Fields::string($payload, 'messageUuid'),
            Fields::string($payload, 'recipientEmail'),
            Fields::string($payload, 'stateSlug'),
            Fields::string($payload, 'createdAt'),
            Fields::optionalString($payload, 'reason'),
            Fields::optionalString($payload, 'sentAt'),
            Fields::optionalString($payload, 'failedAt'),
        );
    }
}

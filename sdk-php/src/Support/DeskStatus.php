<?php

declare(strict_types=1);

namespace HaakCo\Custd\Support;

use HaakCo\Custd\Fields;

/** Delivery health and recent inbound reply status for a desk. */
final readonly class DeskStatus
{
    public function __construct(
        public int $failedDeliveryCount,
        public ?string $oldestWaitingEmailAt = null,
        public ?string $lastInboundReplyAt = null,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::integer($payload, 'failedDeliveryCount'),
            Fields::optionalString($payload, 'oldestWaitingEmailAt'),
            Fields::optionalString($payload, 'lastInboundReplyAt'),
        );
    }
}

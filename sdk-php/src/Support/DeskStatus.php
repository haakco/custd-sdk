<?php

declare(strict_types=1);

namespace HaakCo\Custd\Support;

use HaakCo\Custd\Fields;

/** Delivery health, recent inbound reply status and today's use of a desk. */
final readonly class DeskStatus
{
    public function __construct(
        public int $failedDeliveryCount,
        public DeskUsage $usageToday,
        public FairUseCaps $fairUseCaps,
        public bool $betaFreeTier,
        public ?string $oldestWaitingEmailAt = null,
        public ?string $lastInboundReplyAt = null,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::integer($payload, 'failedDeliveryCount'),
            DeskUsage::fromPayload(Fields::object($payload, 'usageToday')),
            FairUseCaps::fromPayload(Fields::object($payload, 'fairUseCaps')),
            Fields::boolean($payload, 'betaFreeTier'),
            Fields::optionalString($payload, 'oldestWaitingEmailAt'),
            Fields::optionalString($payload, 'lastInboundReplyAt'),
        );
    }
}

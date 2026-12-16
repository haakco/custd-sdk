<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\CampaignEmail;

use HaakCo\Custd\Fields;

final readonly class CRMSyncDeliveryList
{
    /** @param list<CRMSyncDelivery> $deliveries */
    public function __construct(public array $deliveries)
    {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(array_map(CRMSyncDelivery::fromPayload(...), Fields::objects($payload, 'deliveries')));
    }
}

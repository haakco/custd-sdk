<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\CampaignEmail;

final readonly class CampaignMessageArchiveFilter
{
    public function __construct(
        public ?string $recipient = null,
        public ?string $deliveryUuid = null,
    ) {
    }
}

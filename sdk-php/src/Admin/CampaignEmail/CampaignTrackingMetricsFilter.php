<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\CampaignEmail;

final readonly class CampaignTrackingMetricsFilter
{
    public function __construct(
        public ?string $deliveryUuid = null,
        public ?string $runId = null,
        public ?string $journeyId = null,
    ) {
    }
}

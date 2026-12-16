<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\CampaignEmail;

use HaakCo\Custd\Fields;

final readonly class CampaignTrackingStepSummary
{
    public function __construct(
        public string $stepId,
        public ?string $emailVersion,
        public CampaignTrackingCounts $counts,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'stepId'),
            Fields::optionalString($payload, 'emailVersion'),
            CampaignTrackingCounts::fromPayload(Fields::object($payload, 'counts')),
        );
    }
}

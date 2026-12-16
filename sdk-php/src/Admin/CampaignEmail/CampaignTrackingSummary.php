<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\CampaignEmail;

use HaakCo\Custd\Fields;

final readonly class CampaignTrackingSummary
{
    /** @param list<CampaignTrackingStepSummary> $byStep */
    public function __construct(
        public CampaignTrackingCounts $counts,
        public ?string $deliveryUuid = null,
        public ?string $runId = null,
        public ?string $journeyId = null,
        public array $byStep = [],
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            CampaignTrackingCounts::fromPayload(Fields::object($payload, 'counts')),
            Fields::optionalString($payload, 'deliveryUuid'),
            Fields::optionalString($payload, 'runId'),
            Fields::optionalString($payload, 'journeyId'),
            array_map(CampaignTrackingStepSummary::fromPayload(...), Fields::optionalObjects($payload, 'byStep') ?? []),
        );
    }
}

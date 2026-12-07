<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\CampaignEmail;

use HaakCo\Custd\Fields;

final readonly class CampaignJourneyList
{
    /** @param list<CampaignJourney> $journeys */
    public function __construct(public array $journeys)
    {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(array_map(CampaignJourney::fromPayload(...), Fields::objects($payload, 'journeys')));
    }
}

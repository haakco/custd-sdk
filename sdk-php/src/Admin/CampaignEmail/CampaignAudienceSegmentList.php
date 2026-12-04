<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\CampaignEmail;

use HaakCo\Custd\Fields;

final readonly class CampaignAudienceSegmentList
{
    /** @param list<CampaignAudienceSegment> $segments */
    public function __construct(public array $segments)
    {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(array_map(CampaignAudienceSegment::fromPayload(...), Fields::objects($payload, 'segments')));
    }
}

<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\CampaignEmail;

use HaakCo\Custd\Fields;

final readonly class CampaignAudienceListResponse
{
    /**
     * @param list<CampaignAudienceList> $lists
     */
    public function __construct(
        public array $lists,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            array_map(CampaignAudienceList::fromPayload(...), Fields::objects($payload, 'lists')),
        );
    }
}

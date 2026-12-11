<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\CampaignEmail;

use HaakCo\Custd\Fields;

final readonly class CampaignMessageArchiveList
{
    /** @param list<CampaignMessageArchiveItem> $items */
    public function __construct(public array $items)
    {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(array_map(CampaignMessageArchiveItem::fromPayload(...), Fields::objects($payload, 'items')));
    }
}

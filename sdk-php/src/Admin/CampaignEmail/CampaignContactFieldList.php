<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\CampaignEmail;

use HaakCo\Custd\Fields;

final readonly class CampaignContactFieldList
{
    /** @param list<CampaignContactField> $fields */
    public function __construct(public array $fields)
    {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(array_map(CampaignContactField::fromPayload(...), Fields::objects($payload, 'fields')));
    }
}

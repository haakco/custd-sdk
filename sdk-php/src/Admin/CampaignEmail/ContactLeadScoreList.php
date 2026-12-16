<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\CampaignEmail;

use HaakCo\Custd\Fields;

final readonly class ContactLeadScoreList
{
    /** @param list<ContactLeadScore> $scores */
    public function __construct(public array $scores)
    {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(array_map(ContactLeadScore::fromPayload(...), Fields::objects($payload, 'scores')));
    }
}

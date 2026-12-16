<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\CampaignEmail;

use HaakCo\Custd\Fields;

final readonly class LeadScoreRuleList
{
    /** @param list<LeadScoreRule> $rules */
    public function __construct(public array $rules)
    {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(array_map(LeadScoreRule::fromPayload(...), Fields::objects($payload, 'rules')));
    }
}

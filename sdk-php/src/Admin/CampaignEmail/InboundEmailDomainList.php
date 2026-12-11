<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\CampaignEmail;

use HaakCo\Custd\Fields;

final readonly class InboundEmailDomainList
{
    /** @param list<InboundEmailDomain> $domains */
    public function __construct(public array $domains)
    {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(array_map(InboundEmailDomain::fromPayload(...), Fields::objects($payload, 'domains')));
    }
}

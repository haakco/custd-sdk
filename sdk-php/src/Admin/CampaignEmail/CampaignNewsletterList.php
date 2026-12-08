<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\CampaignEmail;

use HaakCo\Custd\Fields;

/** The latest newsletters, newest first. */
final readonly class CampaignNewsletterList
{
    /** @param list<CampaignNewsletter> $newsletters */
    public function __construct(public array $newsletters)
    {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(array_map(CampaignNewsletter::fromPayload(...), Fields::objects($payload, 'newsletters')));
    }
}

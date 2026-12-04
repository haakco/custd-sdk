<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\CampaignEmail;

use HaakCo\Custd\Fields;

final readonly class CampaignContactCSVImport
{
    /** @param list<CampaignContactCSVRefusal> $refusals */
    public function __construct(public int $imported, public array $refusals)
    {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::integer($payload, 'imported'),
            array_map(CampaignContactCSVRefusal::fromPayload(...), Fields::objects($payload, 'refusals')),
        );
    }
}

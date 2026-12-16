<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\CampaignEmail;

use HaakCo\Custd\Fields;

final readonly class CampaignMessageArchiveEraseResponse
{
    public function __construct(public int $erasedCount)
    {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(Fields::integer($payload, 'erasedCount'));
    }
}

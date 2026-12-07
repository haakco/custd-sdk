<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\CampaignEmail;

use HaakCo\Custd\Fields;

/** $recorded is false when the event ID was already reported. */
final readonly class CampaignContactEventReceipt
{
    public function __construct(public bool $recorded)
    {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(Fields::boolean($payload, 'recorded'));
    }
}

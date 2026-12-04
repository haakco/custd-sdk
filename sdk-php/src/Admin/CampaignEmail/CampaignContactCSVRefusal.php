<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\CampaignEmail;

use HaakCo\Custd\Fields;

final readonly class CampaignContactCSVRefusal
{
    public function __construct(public int $row, public ?string $field, public string $reason)
    {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::integer($payload, 'row'),
            Fields::optionalString($payload, 'field'),
            Fields::string($payload, 'reason'),
        );
    }
}

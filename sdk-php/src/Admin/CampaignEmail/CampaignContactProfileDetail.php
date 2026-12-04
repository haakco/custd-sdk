<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\CampaignEmail;

use HaakCo\Custd\Fields;

final readonly class CampaignContactProfileDetail
{
    /** @param list<CampaignContactValue> $values */
    public function __construct(public string $uuid, public string $email, public array $values)
    {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'uuid'),
            Fields::string($payload, 'email'),
            array_map(CampaignContactValue::fromPayload(...), Fields::objects($payload, 'values')),
        );
    }
}

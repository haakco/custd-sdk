<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\CampaignEmail;

use HaakCo\Custd\Fields;

final readonly class EmailAddressCheckResponse
{
    /** @param list<EmailAddressCheckResult> $results */
    public function __construct(public array $results)
    {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(array_map(EmailAddressCheckResult::fromPayload(...), Fields::objects($payload, 'results')));
    }
}

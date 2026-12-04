<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\CampaignEmail;

use HaakCo\Custd\Fields;

final readonly class CampaignEmailSignupForm
{
    public function __construct(
        public bool $enabled,
        public ?string $url = null,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::boolean($payload, 'enabled'),
            Fields::optionalString($payload, 'url'),
        );
    }
}

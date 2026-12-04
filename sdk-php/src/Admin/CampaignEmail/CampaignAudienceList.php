<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\CampaignEmail;

use HaakCo\Custd\Fields;

final readonly class CampaignAudienceList
{
    public function __construct(
        public string $createdAt,
        public string $name,
        public ?string $signupUrl,
        public string $uuid,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'createdAt'),
            Fields::string($payload, 'name'),
            Fields::optionalString($payload, 'signupUrl'),
            Fields::string($payload, 'uuid'),
        );
    }
}

<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\CampaignEmail;

use HaakCo\Custd\Fields;

final readonly class ContactLeadScore
{
    public function __construct(
        public string $email,
        public int $score,
        public string $updatedAt,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'email'),
            Fields::integer($payload, 'score'),
            Fields::string($payload, 'updatedAt'),
        );
    }
}

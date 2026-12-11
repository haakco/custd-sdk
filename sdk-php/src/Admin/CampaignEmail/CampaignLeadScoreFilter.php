<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\CampaignEmail;

final readonly class CampaignLeadScoreFilter
{
    public function __construct(
        public ?string $email = null,
        public ?int $limit = null,
    ) {
    }

    /** @return array<string, string|int|null> */
    public function toQuery(): array
    {
        return [
            'email' => $this->email,
            'limit' => $this->limit,
        ];
    }
}

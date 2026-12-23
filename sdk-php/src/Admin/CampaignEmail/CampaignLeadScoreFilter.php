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
}

<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\CampaignEmail;

final readonly class CampaignAudienceListCreateRequest
{
    public function __construct(
        public string $name,
    ) {
    }

    /** @return array{name: string} */
    public function serialise(): array
    {
        return ['name' => $this->name];
    }
}

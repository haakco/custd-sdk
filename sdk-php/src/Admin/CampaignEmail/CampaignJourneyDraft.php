<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\CampaignEmail;

final readonly class CampaignJourneyDraft
{
    public function __construct(public string $name, public CampaignJourneyDefinition $definition)
    {
    }

    /** @return array<string, mixed> */
    public function serialise(): array
    {
        return ['name' => $this->name, 'definition' => $this->definition->serialise()];
    }
}

<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\CampaignEmail;

/** Starts or resumes a journey when true and pauses it when false. */
final readonly class CampaignJourneyRunRequest
{
    public function __construct(public bool $running)
    {
    }

    /** @return array{running:bool} */
    public function serialise(): array
    {
        return ['running' => $this->running];
    }
}

<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\CampaignEmail;

use HaakCo\Custd\Fields;

/** One email version's results, a or b. Add $linkQuery to its links so Site Insights counts the visits. */
final readonly class CampaignJourneyEmail
{
    public function __construct(
        public string $stepId,
        public string $version,
        public int $sent,
        public int $goals,
        public string $linkQuery,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'stepId'),
            Fields::string($payload, 'version'),
            Fields::integer($payload, 'sent'),
            Fields::integer($payload, 'goals'),
            Fields::string($payload, 'linkQuery'),
        );
    }
}

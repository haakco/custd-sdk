<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\CampaignEmail;

use HaakCo\Custd\Fields;

/** A journey's contact counts. $completed excludes those who reached the goal. */
final readonly class CampaignJourneyContacts
{
    public function __construct(
        public int $active,
        public int $completed,
        public int $goal,
        public int $withdrawn,
        public int $failed,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::integer($payload, 'active'),
            Fields::integer($payload, 'completed'),
            Fields::integer($payload, 'goal'),
            Fields::integer($payload, 'withdrawn'),
            Fields::integer($payload, 'failed'),
        );
    }
}

<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\CampaignEmail;

use HaakCo\Custd\Fields;

final readonly class CampaignTrackingCounts
{
    public function __construct(
        public int $humanOpens,
        public int $automatedOpens,
        public int $humanClicks,
        public int $automatedClicks,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::integer($payload, 'humanOpens'),
            Fields::integer($payload, 'automatedOpens'),
            Fields::integer($payload, 'humanClicks'),
            Fields::integer($payload, 'automatedClicks'),
        );
    }
}

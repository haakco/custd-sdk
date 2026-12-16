<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\SiteDomain;

use HaakCo\Custd\Fields;

/** SiteMailComplaintDay is the mail complaint totals for one UTC day. */
final readonly class SiteMailComplaintDay
{
    /** @param string $date as YYYY-MM-DD */
    public function __construct(
        public string $date,
        public int $reports,
        public int $incidents,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'date'),
            Fields::integer($payload, 'reports'),
            Fields::integer($payload, 'incidents'),
        );
    }
}

<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\SiteDomain;

use HaakCo\Custd\Fields;

/** DMARCDay is the reports for one UTC day. A message passed when DKIM or SPF aligned. */
final readonly class DMARCDay
{
    /** @param string $date as YYYY-MM-DD */
    public function __construct(
        public string $date,
        public int $reports,
        public int $messages,
        public int $passed,
        public int $quarantined,
        public int $rejected,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'date'),
            Fields::integer($payload, 'reports'),
            Fields::integer($payload, 'messages'),
            Fields::integer($payload, 'passed'),
            Fields::integer($payload, 'quarantined'),
            Fields::integer($payload, 'rejected'),
        );
    }
}

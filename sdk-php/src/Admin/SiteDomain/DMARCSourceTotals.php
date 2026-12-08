<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\SiteDomain;

use HaakCo\Custd\Fields;

/** DMARCSourceTotals is one sending address across the kept reports. A message passed when DKIM or SPF aligned. */
final readonly class DMARCSourceTotals
{
    public function __construct(
        public string $address,
        public int $messages,
        public int $passed,
        public int $quarantined,
        public int $rejected,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'address'),
            Fields::integer($payload, 'messages'),
            Fields::integer($payload, 'passed'),
            Fields::integer($payload, 'quarantined'),
            Fields::integer($payload, 'rejected'),
        );
    }
}

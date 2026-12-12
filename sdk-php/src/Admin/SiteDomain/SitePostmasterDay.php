<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\SiteDomain;

use HaakCo\Custd\Fields;

/** SitePostmasterDay is one UTC day's Google Postmaster Tools reading. */
final readonly class SitePostmasterDay
{
    /**
     * @param  string  $date  as YYYY-MM-DD
     * @param  string  $status  ok or no_data
     * @param  string  $polledAt  RFC 3339
     */
    public function __construct(
        public string $date,
        public string $status,
        public string $polledAt,
        public ?float $spamRate = null,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'date'),
            Fields::string($payload, 'status'),
            Fields::string($payload, 'polledAt'),
            Fields::optionalNumber($payload, 'spamRate'),
        );
    }
}

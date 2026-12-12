<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\SiteDomain;

use HaakCo\Custd\Fields;

/** SitePostmasterSummary is the kept Google Postmaster Tools summary for a domain. */
final readonly class SitePostmasterSummary
{
    /**
     * @param  list<SitePostmasterDay>  $days  newest first, for up to 14 days
     * @param  string|null  $lastPolledAt  null until the first Postmaster poll
     * @param  string|null  $latestMetricDate  as YYYY-MM-DD, null until a day exists
     */
    public function __construct(
        public string $domainUuid,
        public string $status,
        public bool $stale,
        public array $days,
        public ?string $lastPolledAt = null,
        public ?string $latestMetricDate = null,
        public ?float $latestSpamRate = null,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'domainUuid'),
            Fields::string($payload, 'status'),
            Fields::boolean($payload, 'stale'),
            array_map(SitePostmasterDay::fromPayload(...), Fields::objects($payload, 'days')),
            Fields::optionalString($payload, 'lastPolledAt'),
            Fields::optionalString($payload, 'latestMetricDate'),
            Fields::optionalNumber($payload, 'latestSpamRate'),
        );
    }
}

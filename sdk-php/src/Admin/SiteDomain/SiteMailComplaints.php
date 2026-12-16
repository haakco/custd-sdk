<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\SiteDomain;

use HaakCo\Custd\Fields;

/** SiteMailComplaints is the kept mail complaint summary for a domain over the last 90 days. */
final readonly class SiteMailComplaints
{
    /**
     * @param  list<SiteMailComplaintDay>  $days  newest first, for up to 90 days
     * @param  list<SiteMailComplaintRecord>  $recent  most recent complaint reports within the 90-day window
     * @param  string|null  $lastReceivedAt  null until the first complaint report
     */
    public function __construct(
        public string $domainUuid,
        public int $totalIncidents,
        public array $days,
        public array $recent,
        public ?string $lastReceivedAt = null,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'domainUuid'),
            Fields::integer($payload, 'totalIncidents'),
            array_map(SiteMailComplaintDay::fromPayload(...), Fields::objects($payload, 'days')),
            array_map(SiteMailComplaintRecord::fromPayload(...), Fields::objects($payload, 'recent')),
            Fields::optionalString($payload, 'lastReceivedAt'),
        );
    }
}

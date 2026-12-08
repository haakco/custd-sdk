<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\SiteDomain;

use HaakCo\Custd\Fields;

/**
 * SiteDMARCReports is what receivers reported about mail sent as a domain.
 * A day without a report is absent from days: no data is not a pass.
 */
final readonly class SiteDMARCReports
{
    /**
     * @param list<DMARCDay> $days
     * @param list<DMARCSourceTotals> $sources
     * @param string|null $lastReceivedAt null until the first report
     */
    public function __construct(
        public string $domainUuid,
        public array $days,
        public array $sources,
        public ?string $lastReceivedAt = null,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'domainUuid'),
            array_map(DMARCDay::fromPayload(...), Fields::objects($payload, 'days')),
            array_map(DMARCSourceTotals::fromPayload(...), Fields::objects($payload, 'sources')),
            Fields::optionalString($payload, 'lastReceivedAt'),
        );
    }
}

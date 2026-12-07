<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\SiteDomain;

use HaakCo\Custd\Fields;

/** SiteSearchInspectionSummary counts a domain's distinct URLs; inspected sums the four index statuses. */
final readonly class SiteSearchInspectionSummary
{
    public function __construct(
        public int $sitemapUrls,
        public int $queued,
        public int $failed,
        public int $inspected,
        public int $indexed,
        public int $crawledNotIndexed,
        public int $discoveredNotCrawled,
        public int $unknown,
        public ?string $lastInspectedAt = null,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::integer($payload, 'sitemapUrls'),
            Fields::integer($payload, 'queued'),
            Fields::integer($payload, 'failed'),
            Fields::integer($payload, 'inspected'),
            Fields::integer($payload, 'indexed'),
            Fields::integer($payload, 'crawledNotIndexed'),
            Fields::integer($payload, 'discoveredNotCrawled'),
            Fields::integer($payload, 'unknown'),
            Fields::optionalString($payload, 'lastInspectedAt'),
        );
    }
}

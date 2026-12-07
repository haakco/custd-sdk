<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\SiteDomain;

use HaakCo\Custd\Fields;

/** SiteSearchSitemapInspections is what a sitemap inspection request queued and skipped. */
final readonly class SiteSearchSitemapInspections
{
    public function __construct(
        public int $sitemapUrlCount,
        public int $queuedCount,
        public int $skippedAlreadyQueuedCount,
        public int $skippedRecentlyDoneCount,
        public int $skippedDailyLimitCount,
        public int $dailyLimit,
        public int $usedToday,
        public int $dailyRemaining,
        public ?string $nextRunAt = null,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::integer($payload, 'sitemapUrlCount'),
            Fields::integer($payload, 'queuedCount'),
            Fields::integer($payload, 'skippedAlreadyQueuedCount'),
            Fields::integer($payload, 'skippedRecentlyDoneCount'),
            Fields::integer($payload, 'skippedDailyLimitCount'),
            Fields::integer($payload, 'dailyLimit'),
            Fields::integer($payload, 'usedToday'),
            Fields::integer($payload, 'dailyRemaining'),
            Fields::optionalString($payload, 'nextRunAt'),
        );
    }
}

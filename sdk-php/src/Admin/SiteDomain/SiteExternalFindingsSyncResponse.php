<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\SiteDomain;

use HaakCo\Custd\Fields;

/** Summary of external findings synced for a domain by one reporter. */
final readonly class SiteExternalFindingsSyncResponse
{
    public function __construct(
        public string $reporter,
        public int $activeCount,
        public int $openedCount,
        public int $fixedCount,
        public string $syncedAt,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'reporter'),
            Fields::integer($payload, 'activeCount'),
            Fields::integer($payload, 'openedCount'),
            Fields::integer($payload, 'fixedCount'),
            Fields::string($payload, 'syncedAt'),
        );
    }
}

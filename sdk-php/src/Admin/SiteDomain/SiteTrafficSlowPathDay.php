<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\SiteDomain;

use HaakCo\Custd\Fields;

/** SiteTrafficSlowPathDay is one UTC day of response times for one slow path. */
final readonly class SiteTrafficSlowPathDay
{
    public function __construct(
        public string $date,
        public int $requests,
        public int $p50Ms,
        public int $p95Ms,
        public int $p99Ms,
        public int $maxMs,
        public int $errorCount = 0,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'date'),
            Fields::integer($payload, 'requests'),
            Fields::integer($payload, 'p50Ms'),
            Fields::integer($payload, 'p95Ms'),
            Fields::integer($payload, 'p99Ms'),
            Fields::integer($payload, 'maxMs'),
            Fields::optionalInteger($payload, 'errorCount') ?? 0,
        );
    }
}

<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\SiteDomain;

use HaakCo\Custd\Fields;

/** SiteTrafficSlowPath is one of the paths with the slowest 95th percentile response time. */
final readonly class SiteTrafficSlowPath
{
    /** @param list<SiteTrafficSlowPathDay> $days */
    public function __construct(
        public string $path,
        public int $requests,
        public int $p95Ms,
        public int $maxMs,
        public ?string $method = null,
        public ?int $p50Ms = null,
        public ?int $p99Ms = null,
        public ?string $peakAt = null,
        public ?int $peakP95Ms = null,
        public array $days = [],
        public int $errorCount = 0,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'path'),
            Fields::integer($payload, 'requests'),
            Fields::integer($payload, 'p95Ms'),
            Fields::integer($payload, 'maxMs'),
            Fields::optionalString($payload, 'method'),
            Fields::optionalInteger($payload, 'p50Ms'),
            Fields::optionalInteger($payload, 'p99Ms'),
            Fields::optionalString($payload, 'peakAt'),
            Fields::optionalInteger($payload, 'peakP95Ms'),
            array_map(SiteTrafficSlowPathDay::fromPayload(...), Fields::optionalObjects($payload, 'days') ?? []),
            Fields::optionalInteger($payload, 'errorCount') ?? 0,
        );
    }
}

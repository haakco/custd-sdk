<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\SiteDomain;

use HaakCo\Custd\Fields;

/** SiteTrafficTotals sums the range; p50Ms, p95Ms, and p99Ms are null without a request. */
final readonly class SiteTrafficTotals
{
    public function __construct(
        public int $requests,
        public int $bytes,
        public int $notFound,
        public ?int $p95Ms = null,
        public ?int $p50Ms = null,
        public ?int $p99Ms = null,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::integer($payload, 'requests'),
            Fields::integer($payload, 'bytes'),
            Fields::integer($payload, 'notFound'),
            Fields::optionalInteger($payload, 'p95Ms'),
            Fields::optionalInteger($payload, 'p50Ms'),
            Fields::optionalInteger($payload, 'p99Ms'),
        );
    }
}

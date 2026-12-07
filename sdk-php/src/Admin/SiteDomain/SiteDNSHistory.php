<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\SiteDomain;

use HaakCo\Custd\Fields;

/** SiteDNSHistory is a domain's record history, newest first. */
final readonly class SiteDNSHistory
{
    /** @param list<SiteDNSPeriod> $periods */
    public function __construct(public array $periods)
    {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(array_map(SiteDNSPeriod::fromPayload(...), Fields::objects($payload, 'periods')));
    }
}

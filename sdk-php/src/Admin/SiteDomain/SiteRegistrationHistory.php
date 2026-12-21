<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\SiteDomain;

use HaakCo\Custd\Fields;

/** SiteRegistrationHistory is a domain's change-only RDAP registration history, newest first. */
final readonly class SiteRegistrationHistory
{
    /** @param list<SiteRegistrationPeriod> $periods */
    public function __construct(public array $periods)
    {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(array_map(
            SiteRegistrationPeriod::fromPayload(...),
            Fields::optionalObjects($payload, 'periods') ?? [],
        ));
    }
}

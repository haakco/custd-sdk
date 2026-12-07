<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\SiteDomain;

use HaakCo\Custd\Fields;

/** SiteAlertDestinationList is every Site's alert destination. */
final readonly class SiteAlertDestinationList
{
    /**
     * @param list<SiteAlertDestination> $destinations
     */
    public function __construct(
        public array $destinations,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            array_map(SiteAlertDestination::fromPayload(...), Fields::objects($payload, 'destinations')),
        );
    }
}

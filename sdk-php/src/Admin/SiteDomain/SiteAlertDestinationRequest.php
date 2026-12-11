<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\SiteDomain;

/**
 * Name the company members, by user UUID, who receive a Site's alerts. An empty list sends them to
 * the tenant's destinations again.
 */
final readonly class SiteAlertDestinationRequest
{
    /** @param list<string> $memberUuids */
    public function __construct(
        public array $memberUuids = [],
    ) {
    }

    /** @return array{memberUuids: list<string>} */
    public function serialise(): array
    {
        return ['memberUuids' => $this->memberUuids];
    }
}

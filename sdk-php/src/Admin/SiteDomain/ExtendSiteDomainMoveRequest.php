<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\SiteDomain;

/** ExtendSiteDomainMoveRequest adds hours to an active move's expiry window. */
final readonly class ExtendSiteDomainMoveRequest
{
    public function __construct(public int $addHours)
    {
    }

    /** @return array{addHours: int} */
    public function toPayload(): array
    {
        return ['addHours' => $this->addHours];
    }
}

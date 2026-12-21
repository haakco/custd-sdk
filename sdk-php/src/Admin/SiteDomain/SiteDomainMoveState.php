<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\SiteDomain;

/** SiteDomainMoveState names the values of SiteDomainMove.state. */
final class SiteDomainMoveState
{
    public const ACTIVE = 'active';
    public const COMPLETED = 'completed';
    public const EXPIRED = 'expired';
    public const CANCELLED = 'cancelled';
}

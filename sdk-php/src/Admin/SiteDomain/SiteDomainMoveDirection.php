<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\SiteDomain;

/** SiteDomainMoveDirection names the values of SiteDomainMove.direction. */
final class SiteDomainMoveDirection
{
    public const MOVE_IN = 'move_in';
    public const MOVE_OUT = 'move_out';
    public const NAMESERVER_CHANGE = 'nameserver_change';
}

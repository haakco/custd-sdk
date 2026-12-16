<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\DomainRelease;

/** How far a holding's release has gone. */
final class DomainHoldingState
{
    public const HELD = 'held';
    public const RELEASING = 'releasing';
    public const RELEASED = 'released';
}

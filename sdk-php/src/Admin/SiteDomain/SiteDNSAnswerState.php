<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\SiteDomain;

/**
 * SiteDNSAnswerState names the values of SiteDNSPeriod.state: how a record's servers answered.
 * A value Custd adds later still decodes as a plain string.
 */
final class SiteDNSAnswerState
{
    /** Every server gave the same answer. */
    public const STEADY = 'steady';
    /** Servers disagreed; contents is everything they gave. */
    public const MIXED = 'mixed';
    /** An address kept changing inside one pool; contents is the pool. */
    public const ROTATING = 'rotating';
}

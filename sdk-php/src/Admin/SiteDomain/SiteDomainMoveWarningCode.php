<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\SiteDomain;

/** SiteDomainMoveWarningCode names the values of SiteDomainMoveWarning.code. */
final class SiteDomainMoveWarningCode
{
    public const HIGH_TTL = 'high_ttl';
    public const DROPPED_RECORD = 'dropped_record';
    public const MAIL_DROPPED = 'mail_dropped';
    public const STALE_DS = 'stale_ds';
    public const REGRESSED = 'regressed';
}

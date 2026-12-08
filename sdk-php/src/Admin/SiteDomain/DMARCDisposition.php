<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\SiteDomain;

/** DMARCDisposition names the values of DMARCSource.disposition: what a receiver did with messages. */
final class DMARCDisposition
{
    public const NONE = 'none';
    public const QUARANTINE = 'quarantine';
    public const REJECT = 'reject';
}

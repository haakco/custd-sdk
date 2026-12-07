<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\SiteDomain;

/**
 * SiteDNSOutcome names the values of SiteDNSLookup.outcome.
 * UNKNOWN means no server gave an answer; never read it as missing.
 * A value Custd adds later still decodes as a plain string.
 */
final class SiteDNSOutcome
{
    public const FOUND = 'found';
    public const MISSING = 'missing';
    public const UNKNOWN = 'unknown';
}

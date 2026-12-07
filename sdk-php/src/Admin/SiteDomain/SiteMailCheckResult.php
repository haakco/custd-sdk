<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\SiteDomain;

/**
 * SiteMailCheckResult names the values of MailCheck.result; lastResult is never UNKNOWN.
 * UNKNOWN means nothing definite was learned; never read it as failed.
 * A value Custd adds later still decodes as a plain string.
 */
final class SiteMailCheckResult
{
    public const PASSED = 'passed';
    public const FAILED = 'failed';
    public const UNKNOWN = 'unknown';
}

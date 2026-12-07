<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\SiteDomain;

/**
 * SiteDNSExpectationResult names the values of SiteDNSExpectation.result.
 * UNKNOWN means no server gave an answer; never read it as missing.
 * A value Custd adds later still decodes as a plain string.
 */
final class SiteDNSExpectationResult
{
    public const PENDING = 'pending';
    public const MATCHED = 'matched';
    public const DIFFERENT = 'different';
    public const MISSING = 'missing';
    public const UNKNOWN = 'unknown';
}

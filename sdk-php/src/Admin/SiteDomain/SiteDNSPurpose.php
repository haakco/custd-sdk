<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\SiteDomain;

/**
 * SiteDNSPurpose names the values of SiteDNSLookup.purpose.
 * A value Custd adds later still decodes as a plain string.
 */
final class SiteDNSPurpose
{
    public const DELEGATION = 'delegation';
    public const WEBSITE = 'website';
    public const MAIL = 'mail';
    public const SPF = 'spf';
    public const DMARC = 'dmarc';
    public const DKIM = 'dkim';
    public const SAFETY = 'safety';
}

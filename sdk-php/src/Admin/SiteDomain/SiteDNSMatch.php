<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\SiteDomain;

/**
 * SiteDNSMatch names the values of DNSExpectation.match: how a declared record is compared.
 * A value Custd adds later still decodes as a plain string.
 */
final class SiteDNSMatch
{
    /** Exactly the declared values and no others of that type. */
    public const EXACT = 'exact';
    /** One SPF policy that lets every declared sender through. */
    public const SPF = 'spf';
    /** One valid DMARC policy that carries every declared tag. */
    public const DMARC = 'dmarc';
}

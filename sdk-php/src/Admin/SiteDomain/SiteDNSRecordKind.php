<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\SiteDomain;

/**
 * SiteDNSRecordKind names the values of SiteDNSPeriod.recordKind. SPF and DMARC are their TXT
 * policies, followed apart from a name's other TXT records.
 * A value Custd adds later still decodes as a plain string.
 */
final class SiteDNSRecordKind
{
    public const A = 'A';
    public const AAAA = 'AAAA';
    public const CNAME = 'CNAME';
    public const MX = 'MX';
    public const NS = 'NS';
    public const TXT = 'TXT';
    public const SPF = 'SPF';
    public const DMARC = 'DMARC';
    public const CAA = 'CAA';
    public const DS = 'DS';
    public const DNSKEY = 'DNSKEY';
}

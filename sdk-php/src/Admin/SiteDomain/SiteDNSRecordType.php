<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\SiteDomain;

/**
 * SiteDNSRecordType names the values of recordType on SiteDNSLookup and SiteDNSRecord; CNAME is only ever returned.
 * A value Custd adds later still decodes as a plain string.
 */
final class SiteDNSRecordType
{
    public const A = 'A';
    public const AAAA = 'AAAA';
    public const CNAME = 'CNAME';
    public const MX = 'MX';
    public const NS = 'NS';
    public const SOA = 'SOA';
    public const TXT = 'TXT';
}

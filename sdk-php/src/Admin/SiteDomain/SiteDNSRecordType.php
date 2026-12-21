<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\SiteDomain;

/**
 * SiteDNSRecordType names the values of recordType on DNS lookups, records and expectations; SOA cannot be expected.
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
    public const CAA = 'CAA';
    public const DS = 'DS';
    public const DNSKEY = 'DNSKEY';
    public const RRSIG = 'RRSIG';
}

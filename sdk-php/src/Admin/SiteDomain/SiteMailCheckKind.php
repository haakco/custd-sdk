<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\SiteDomain;

/**
 * SiteMailCheckKind names the values of MailCheck.kind.
 * A value Custd adds later still decodes as a plain string.
 */
final class SiteMailCheckKind
{
    /** A mail server's name has an address of its own, not an alias. */
    public const ADDRESS = 'address';
    /** A mail server offers encryption with a certificate for its name. */
    public const ENCRYPTION = 'encryption';
    /** A sending address's reverse DNS gives its name. */
    public const REVERSE_DNS = 'reverse-dns';
    /** The name gives the sending address back. */
    public const FORWARD_DNS = 'forward-dns';
    /** The sending address is not on NordSpam. */
    public const BLOCKLIST_NORDSPAM = 'blocklist-nordspam';
    /** The sending address is not on PSBL. */
    public const BLOCKLIST_PSBL = 'blocklist-psbl';
}

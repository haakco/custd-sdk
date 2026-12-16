<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\DomainRelease;

/** Why a holding cannot be released now. */
final class DomainHoldingInUse
{
    public const DNS_POINTS_HERE = 'dns_points_here';
    public const MAIL_ROUTES_HERE = 'mail_routes_here';
    public const PEOPLE_SIGN_IN = 'people_sign_in';
    /** The name's DNS could not be read, so whether it is in use is unknown. */
    public const RESOLVER_UNAVAILABLE = 'resolver_unavailable';
}

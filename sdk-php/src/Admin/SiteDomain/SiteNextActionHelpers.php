<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\SiteDomain;

/** What SiteNextAction offers beside its fields. */
trait SiteNextActionHelpers
{
    public const KIND_VERIFY = 'verify';

    public const KIND_OUTAGE = 'outage';

    public const KIND_CERTIFICATE = 'certificate';

    public const KIND_RECONNECT_SEARCH = 'reconnect-search';

    public const KIND_FINDING = 'finding';

    public const KIND_FIRST_AUDIT_PENDING = 'first-audit-pending';

    public const KIND_CONNECT_SEARCH = 'connect-search';
}

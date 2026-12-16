<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\CompanyDomain;

/** How much a new proof covers. */
final class CompanyDomainScope
{
    /** The registrable domain, so one record covers every name under it. The default. */
    public const DOMAIN = 'domain';
    /** Only the name given, for a company that cannot edit its parent's DNS. */
    public const NAME = 'name';
}

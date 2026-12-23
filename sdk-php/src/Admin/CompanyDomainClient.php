<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin;

/**
 * CompanyDomainClient manages the domains a company proves it controls in DNS. A proven domain covers
 * itself and every name under it on apps, sign-in, reply email and Site Insights. Each call acts on the
 * caller's company; a platform operator names another with `$companySlug`. It needs `sites.manage`;
 * approve and withdrawApproval need `platform.sites.approve`.
 */
final class CompanyDomainClient
{
    use ApiClient;
    use CompanyDomainClientOperations;
}

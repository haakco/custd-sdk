<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin;

/**
 * SiteStatusPageClient publishes the public status page of the Site a domain belongs to. It is
 * reached through SiteDomainClient::statusPage(). Every call names the Site by one of its domains.
 * A system administrator names the tenant with the company slug; a tenant credential leaves it null.
 *
 * Customers subscribe, confirm and unsubscribe on the public page itself; nothing here manages
 * subscribers.
 */
final class SiteStatusPageClient
{
    use SiteStatusPageClientOperations;

    public function __construct(private readonly ApiHttp $http)
    {
    }
}

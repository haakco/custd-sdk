<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin;

/**
 * SiteNextActionClient reads what to do next: one domain's status and most important actions, and
 * the portfolio of every domain, worst first. Custd ranks them once, in a fixed order that never
 * depends on AI. It is reached through SiteDomainClient::nextActions(). A site-bound credential
 * reads only its own Site; a site_insights.read credential (ProvisioningClient's
 * SCOPE_TEMPLATE_SITE_INSIGHTS_READ) reads these two calls for every Site and nothing else.
 */
final class SiteNextActionClient
{
    use SiteNextActionClientOperations;

    public function __construct(private readonly ApiHttp $http)
    {
    }
}

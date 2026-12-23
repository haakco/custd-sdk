<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin;

/**
 * SiteMonitoringClient keeps a domain's scheduled-job heartbeats, its private-network uptime agent and
 * its maintenance windows. It is reached through SiteDomainClient::monitoring(). A system administrator
 * names the tenant with the company slug where a route accepts one; a tenant credential leaves it null.
 * Credentials (heartbeat and agent tokens) are in the create and rotate answers only, once.
 */
final class SiteMonitoringClient
{
    use SiteMonitoringClientOperations;

    public function __construct(private readonly ApiHttp $http)
    {
    }
}

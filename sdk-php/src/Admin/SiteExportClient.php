<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin;

/**
 * SiteExportClient reads everything Custd keeps about one domain, so a client can take its data
 * elsewhere. It is reached through SiteDomainClient::export(). A bad offset or limit is a plain 400
 * with no code. A system administrator names the tenant with the company slug.
 */
final class SiteExportClient
{
    use SiteExportClientOperations;

    public function __construct(private readonly ApiHttp $http)
    {
    }
}

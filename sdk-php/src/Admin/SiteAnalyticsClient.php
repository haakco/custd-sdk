<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin;

/**
 * SiteAnalyticsClient connects a domain to its GA4 property and reads the imported numbers. It is
 * reached through SiteDomainClient::analytics(). A system administrator names the tenant with the
 * company slug.
 */
final class SiteAnalyticsClient
{
    use SiteAnalyticsClientOperations;

    /** The problem code of the 400 returned unless propertyId is a GA4 property's numeric ID. */
    public const ANALYTICS_PROPERTY_INVALID_CODE = 'site_analytics_property_invalid';

    /** The problem code of the 404 returned when disconnecting a domain that is not connected to GA4. */
    public const ANALYTICS_CONNECTION_NOT_FOUND_CODE = 'site_analytics_connection_not_found';

    public function __construct(private readonly ApiHttp $http)
    {
    }
}

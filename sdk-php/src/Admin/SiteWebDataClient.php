<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin;

/**
 * SiteWebDataClient reads a Site's public web data (domain inventory, competitor pages, referring
 * domains, topic trends, content gaps) and keeps its keyword lists. It is reached through
 * SiteDomainClient::webData(). Every call is Site-scoped: a site-bound credential passes a null
 * Site UUID for its own Site. A system administrator names the tenant with the company slug.
 */
final class SiteWebDataClient
{
    use SiteWebDataClientOperations;

    /** The problem code of the 404 returned when the Site has no keyword list of that name. */
    public const KEYWORD_LIST_NOT_FOUND_CODE = 'site_keyword_list_not_found';

    /** The problem code of the 409 returned once the Site keeps the most keyword lists it may. */
    public const KEYWORD_LIST_LIMIT_CODE = 'site_keyword_list_limit';

    public function __construct(private readonly ApiHttp $http)
    {
    }
}

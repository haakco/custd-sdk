<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin;

use HaakCo\Custd\Admin\SiteDomain\SearchPoolQueryPage;
use HaakCo\Custd\Admin\SiteDomain\SearchPoolSetting;
use HaakCo\Custd\Admin\SiteDomain\SearchPoolSettingRequest;

/**
 * SiteSearchPoolClient joins or leaves the tenant-wide shared search pool and reads its pooled
 * queries. It is reached through SiteDomainClient::searchPool(). A site-bound credential is refused
 * with {@see self::SEARCH_POOL_SITE_BOUND_CODE}. A system administrator names the tenant with the
 * company slug; a tenant credential leaves it null.
 */
final class SiteSearchPoolClient
{
    use SiteSearchPoolClientOperations;

    /** The problem code of the 403 returned when reading the pool's queries before joining it. */
    public const SEARCH_POOL_NOT_JOINED_CODE = 'site_search_pool_not_joined';

    /** The problem code of the 403 returned for any pool call from a credential bound to one Site. */
    public const SEARCH_POOL_SITE_BOUND_CODE = 'site_search_pool_site_bound';

    /** The problem code of the 400 returned for a setting without a true or false joined. */
    public const SEARCH_POOL_SETTING_INVALID_CODE = 'site_search_pool_setting_invalid';

    /** The problem code of the 400 returned for a search over SearchPoolQueryPage::MAX_SEARCH_LENGTH or a bad limit. */
    public const SEARCH_POOL_QUERY_INVALID_CODE = 'site_search_pool_query_invalid';

    /**
     * The shared search pool terms version current when this SDK was released
     * (https://custd.com/docs/terms/shared-search-pool/). A join must name the version the server
     * requires now, which getSearchPool() reports as SearchPoolSetting::$termsVersion; prefer that
     * live value, since this constant goes stale when the terms change. A missing or stale version is
     * refused with a plain 400 that carries no code.
     */
    public const SEARCH_POOL_TERMS_VERSION = '2026-11-18';

    public function __construct(private readonly ApiHttp $http)
    {
    }

    /**
     * Join (true) or leave (false) the pool. Joining is consent the caller gives to the pool terms,
     * so it must name the $termsVersion it accepts; joining without one throws
     * \InvalidArgumentException before any request. Leaving sends no version.
     */
    public function setSearchPool(bool $joined, ?string $termsVersion, ?string $companySlug = null): SearchPoolSetting
    {
        if ($joined && trim($termsVersion ?? '') === '') {
            throw new \InvalidArgumentException('custd: joining the shared search pool requires the accepted termsVersion');
        }
        $request = new SearchPoolSettingRequest($joined, $joined ? $termsVersion : null);

        return SearchPoolSetting::fromPayload($this->http->object(
            'PUT',
            '/api/v1/site-domains/search-pool',
            ['companySlug' => $companySlug],
            $request->serialise(),
        ));
    }
}

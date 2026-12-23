<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin;

use HaakCo\Custd\Admin\SiteDomain\SiteRankings;

/**
 * SiteRankingClient tracks a domain's own keyword positions from Search Console. It is reached
 * through SiteDomainClient::rankings(). A system administrator names the tenant with the company
 * slug; a tenant credential leaves it null.
 */
final class SiteRankingClient
{
    use SiteRankingClientOperations;

    /** The problem code of the 400 returned for a bad keyword, country, device or notify position. */
    public const TRACKED_KEYWORD_INVALID_CODE = 'site_tracked_keyword_invalid';

    /** The problem code of the 409 returned once the Site tracks SiteRankings::MAX_KEYWORDS keywords. */
    public const TRACKED_KEYWORD_LIMIT_CODE = 'site_tracked_keyword_limit';

    /** The problem code of the 409 returned when the domain already tracks the keyword in that country and device. */
    public const TRACKED_KEYWORD_DUPLICATE_CODE = 'site_tracked_keyword_duplicate';

    /** The problem code of the 404 returned when the domain does not track the keyword. */
    public const TRACKED_KEYWORD_NOT_FOUND_CODE = 'site_tracked_keyword_not_found';

    /** The problem code of the 400 returned unless days is 1 to SiteRankings::MAX_DAYS. */
    public const RANKINGS_DAYS_INVALID_CODE = 'site_rankings_days_invalid';

    public function __construct(private readonly ApiHttp $http)
    {
    }
}

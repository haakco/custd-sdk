<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin;

use HaakCo\Custd\Admin\SiteDomain\SiteCampaignLinkList;

/**
 * SiteCampaignLinkClient keeps a domain's saved UTM campaign links. It is reached through
 * SiteDomainClient::campaignLinks(). A system administrator names the tenant with the company
 * slug; a tenant credential leaves it null.
 */
final class SiteCampaignLinkClient
{
    use SiteCampaignLinkClientOperations;

    /** The problem code of the 409 returned when the domain already has an active link with this tagged URL. */
    public const CAMPAIGN_LINK_TAKEN_CODE = 'site_campaign_link_taken';

    /** The problem code of the 409 returned once the domain keeps SiteCampaignLinkList::MAX_LINKS active links. */
    public const CAMPAIGN_LINK_LIMIT_CODE = 'site_campaign_link_limit';

    public function __construct(private readonly ApiHttp $http)
    {
    }
}

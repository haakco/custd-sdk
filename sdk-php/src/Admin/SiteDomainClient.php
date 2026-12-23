<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin;

use HaakCo\Custd\Admin\SiteDomain\SavedSiteReportList;

/**
 * SiteDomainClient claims the hosts a site serves, proves the tenant controls
 * them, and reads the findings of their scheduled audits. It is reached through
 * CustdClient::adminSiteDomains().
 *
 * Every operation takes an optional company slug: a system administrator names
 * the tenant with it, a tenant credential leaves it null.
 */
final class SiteDomainClient
{
    use ApiClient;
    use SiteDomainClientOperations;

    /** The problem code of the 409 returned when an unverified domain is asked for an audit. */
    public const NOT_VERIFIED_CODE = 'site_domain_not_verified';

    /** The problem code of the 409 returned when this deployment has no account or key for a search provider. */
    public const SEARCH_NOT_CONFIGURED_CODE = 'site_search_not_configured';

    /** The problem code of the 404 returned when disconnecting a provider the domain is not connected to. */
    public const SEARCH_CONNECTION_NOT_FOUND_CODE = 'site_search_connection_not_found';

    /** The problem code of the 400 returned when a page tool names a URL off the domain's own host. */
    public const PAGE_NOT_ON_DOMAIN_CODE = 'site_page_not_on_domain';

    /** The problem code of the 429 returned once the domain's hourly page rechecks are used up. */
    public const PAGE_RECHECK_LIMIT_CODE = 'site_page_recheck_limit';

    /** The problem code of the 404 returned by getPageFacts when no audit or recheck has read the page yet. */
    public const PAGE_NOT_READ_CODE = 'site_page_not_read';

    /** The problem code of the 409 returned when retrying a search connection that is not failing. */
    public const SEARCH_RETRY_NOT_FAILING_CODE = 'site_search_retry_not_failing';

    /** How many rechecks listPageRechecks reads in one call. */
    public const PAGE_RECHECK_READ_LIMIT = 30;

    /** The problem code of the 422 returned when a domain created without a Site matches no one Site. */
    public const SITE_CHOICE_REQUIRED_CODE = 'site_choice_required';

    /** The problem code of the 400 returned when a URL to inspect is not an http(s) URL on the domain's host. */
    public const SEARCH_INSPECTION_URL_INVALID_CODE = 'site_search_inspection_url_invalid';

    /** The problem code of the 409 returned when the domain is unverified or not connected to Google. */
    public const SEARCH_INSPECTION_NOT_CONNECTED_CODE = 'site_search_inspection_not_connected';

    /** The problem code of the 429 returned once the tenant's daily URL inspections are used up. */
    public const SEARCH_INSPECTION_LIMIT_CODE = 'site_search_inspection_limit';

    /** The problem code of the 409 returned when enabling IndexNow on an unverified domain. */
    public const INDEXNOW_DOMAIN_UNVERIFIED_CODE = 'site_indexnow_domain_unverified';

    /** The problem code of the 409 returned when verifying or submitting before IndexNow is enabled. */
    public const INDEXNOW_NOT_ENABLED_CODE = 'site_indexnow_not_enabled';

    /** The problem code of the 409 returned when submitting before the key file is verified. */
    public const INDEXNOW_KEY_UNVERIFIED_CODE = 'site_indexnow_key_unverified';

    /** The problem code of the 400 returned unless urls are 1 to 100 distinct http(s) URLs on the domain's host. */
    public const INDEXNOW_URLS_INVALID_CODE = 'site_indexnow_urls_invalid';

    /** The problem code of the 429 returned once the tenant's daily IndexNow URLs are used up. */
    public const INDEXNOW_LIMIT_CODE = 'site_indexnow_limit';

    /** The problem code of the 400 returned when a Lighthouse page is off the domain's host or is its home page. */
    public const LIGHTHOUSE_PAGE_NOT_EXTRA_CODE = 'site_lighthouse_page_not_extra';

    /** The problem code of the 409 returned when the domain already has a saved report with that name. */
    public const SAVED_REPORT_NAME_TAKEN_CODE = 'saved_site_report_name_taken';

    /** The problem code of the 409 returned once the domain keeps SavedSiteReportList::MAX_REPORTS saved reports. */
    public const SAVED_REPORT_LIMIT_CODE = 'saved_site_report_limit';

    /** Track the domain's own keyword positions from Search Console. */
    public function rankings(): SiteRankingClient
    {
        return new SiteRankingClient($this->http);
    }

    /** Read the domain's traffic and AI visibility from its access logs. */
    public function accessLogs(): SiteAccessLogClient
    {
        return new SiteAccessLogClient($this->http);
    }

    /** Read a Site's public web data and keep its keyword lists. */
    public function webData(): SiteWebDataClient
    {
        return new SiteWebDataClient($this->http);
    }

    /** Keep the domains' saved UTM campaign links. */
    public function campaignLinks(): SiteCampaignLinkClient
    {
        return new SiteCampaignLinkClient($this->http);
    }

    /** Publish, preview and withdraw the public status page of a domain's Site, and post updates to it. */
    public function statusPage(): SiteStatusPageClient
    {
        return new SiteStatusPageClient($this->http);
    }

    /** Read what to do next for one domain, and every domain's status and first action. */
    public function nextActions(): SiteNextActionClient
    {
        return new SiteNextActionClient($this->http);
    }

    /** Join or leave the tenant's shared search pool and read its pooled queries. */
    public function searchPool(): SiteSearchPoolClient
    {
        return new SiteSearchPoolClient($this->http);
    }

    /** Connect a domain to GA4 and read its imported numbers. */
    public function analytics(): SiteAnalyticsClient
    {
        return new SiteAnalyticsClient($this->http);
    }

    /** Export everything Custd keeps about a domain. */
    public function export(): SiteExportClient
    {
        return new SiteExportClient($this->http);
    }

    /** Manage Site Insights AI settings and read billing usage. */
    public function ai(): SiteAIClient
    {
        return new SiteAIClient($this->http);
    }

    /** Keep a domain's scheduled-job heartbeats, private uptime agent and maintenance windows. */
    public function monitoring(): SiteMonitoringClient
    {
        return new SiteMonitoringClient($this->http);
    }
}

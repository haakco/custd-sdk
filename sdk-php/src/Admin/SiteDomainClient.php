<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin;

use HaakCo\Custd\Admin\SiteDomain\SavedSiteReportList;
use HaakCo\Custd\Admin\SiteDomain\SiteDNSCheck;
use HaakCo\Custd\Admin\SiteDomain\SiteDNSExpectationList;
use HaakCo\Custd\Admin\SiteDomain\SiteDNSExpectationsRequest;
use HaakCo\Custd\Admin\SiteDomain\SiteDNSHistory;
use HaakCo\Custd\Admin\SiteDomain\SiteRegistrationHistory;
use HaakCo\Custd\Admin\SiteDomain\SiteDomainMove;
use HaakCo\Custd\Admin\SiteDomain\SiteDomainMoveList;
use HaakCo\Custd\Admin\SiteDomain\StartSiteDomainMoveRequest;
use HaakCo\Custd\Admin\SiteDomain\ExtendSiteDomainMoveRequest;
use HaakCo\Custd\Path;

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

    /** Read a domain's DNS check state and its last completed reading. */
    public function getDNSCheck(string $domainUuid, ?string $companySlug = null): SiteDNSCheck
    {
        return SiteDNSCheck::fromPayload($this->http->object('GET', '/api/v1/site-domains/' . Path::segment($domainUuid) . '/dns-check', ['companySlug' => $companySlug]));
    }

    /** Queue a DNS check; the route answers 202. Read the result with getDNSCheck(). */
    public function requestDNSCheck(string $domainUuid, ?string $companySlug = null): SiteDNSCheck
    {
        return SiteDNSCheck::fromPayload($this->http->object('POST', '/api/v1/site-domains/' . Path::segment($domainUuid) . '/dns-check', ['companySlug' => $companySlug]));
    }

    /** Read the records the domain should publish and whether each does. */
    public function listDNSExpectations(string $domainUuid, ?string $companySlug = null): SiteDNSExpectationList
    {
        return SiteDNSExpectationList::fromPayload(
            $this->http->object('GET', '/api/v1/site-domains/' . Path::segment($domainUuid) . '/dns-expectations', ['companySlug' => $companySlug])
        );
    }

    /** Replace the records the domain should publish. An empty list removes them all. */
    public function setDNSExpectations(
        string $domainUuid,
        SiteDNSExpectationsRequest $request,
        ?string $companySlug = null,
    ): SiteDNSExpectationList {
        return SiteDNSExpectationList::fromPayload(
            $this->http->object('PUT', '/api/v1/site-domains/' . Path::segment($domainUuid) . '/dns-expectations', ['companySlug' => $companySlug], $request->toPayload())
        );
    }

    /** Read how the domain's records have changed, newest first. */
    public function listDNSHistory(string $domainUuid, ?string $companySlug = null): SiteDNSHistory
    {
        return SiteDNSHistory::fromPayload($this->http->object('GET', '/api/v1/site-domains/' . Path::segment($domainUuid) . '/dns-history', ['companySlug' => $companySlug]));
    }

    /** Read change-only RDAP registration readings for a domain, newest first. */
    public function getRegistrationHistory(string $domainUuid, ?string $companySlug = null): SiteRegistrationHistory
    {
        return SiteRegistrationHistory::fromPayload(
            $this->http->object('GET', '/api/v1/site-domains/' . Path::segment($domainUuid) . '/registration-history', ['companySlug' => $companySlug])
        );
    }

    /** List a domain's move workflows, newest first. */
    public function listDomainMoves(string $domainUuid, ?string $companySlug = null): SiteDomainMoveList
    {
        return SiteDomainMoveList::fromPayload($this->http->object('GET', '/api/v1/site-domains/' . Path::segment($domainUuid) . '/moves', ['companySlug' => $companySlug]));
    }

    /** Start tracking a move-in, move-out, or nameserver change. */
    public function startDomainMove(
        string $domainUuid,
        StartSiteDomainMoveRequest $request,
        ?string $companySlug = null,
    ): SiteDomainMove {
        return SiteDomainMove::fromPayload(
            $this->http->object('POST', '/api/v1/site-domains/' . Path::segment($domainUuid) . '/moves', ['companySlug' => $companySlug], $request->toPayload())
        );
    }

    /** Read one move workflow by UUID. */
    public function getDomainMove(string $domainUuid, string $moveUuid, ?string $companySlug = null): SiteDomainMove
    {
        return SiteDomainMove::fromPayload(
            $this->http->object('GET', '/api/v1/site-domains/' . Path::segment($domainUuid) . '/moves/' . Path::segment($moveUuid), ['companySlug' => $companySlug])
        );
    }

    /** Extend an active move's expiry window. */
    public function extendDomainMove(
        string $domainUuid,
        string $moveUuid,
        ExtendSiteDomainMoveRequest $request,
        ?string $companySlug = null,
    ): SiteDomainMove {
        return SiteDomainMove::fromPayload(
            $this->http->object(
                'POST',
                '/api/v1/site-domains/' . Path::segment($domainUuid) . '/moves/' . Path::segment($moveUuid) . '/extend',
                ['companySlug' => $companySlug],
                $request->toPayload(),
            )
        );
    }

    /** Cancel an active move workflow. */
    public function cancelDomainMove(string $domainUuid, string $moveUuid, ?string $companySlug = null): SiteDomainMove
    {
        return SiteDomainMove::fromPayload(
            $this->http->object('POST', '/api/v1/site-domains/' . Path::segment($domainUuid) . '/moves/' . Path::segment($moveUuid) . '/cancel', ['companySlug' => $companySlug])
        );
    }
}

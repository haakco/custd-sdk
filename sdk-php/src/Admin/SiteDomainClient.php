<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin;

use HaakCo\Custd\Admin\SiteDomain\CreateSiteDomainRequest;
use HaakCo\Custd\Admin\SiteDomain\SavedSiteReport;
use HaakCo\Custd\Admin\SiteDomain\SavedSiteReportList;
use HaakCo\Custd\Admin\SiteDomain\SavedSiteReportRequest;
use HaakCo\Custd\Admin\SiteDomain\SiteAuditDelta;
use HaakCo\Custd\Admin\SiteDomain\SiteAuditPageList;
use HaakCo\Custd\Admin\SiteDomain\SiteLighthousePages;
use HaakCo\Custd\Admin\SiteDomain\SiteDMARCReportRequest;
use HaakCo\Custd\Admin\SiteDomain\SiteDMARCReports;
use HaakCo\Custd\Admin\SiteDomain\SiteMailCheck;
use HaakCo\Custd\Admin\SiteDomain\SiteMailComplaintRequest;
use HaakCo\Custd\Admin\SiteDomain\SiteMailComplaints;
use HaakCo\Custd\Admin\SiteDomain\SiteMailSendersRequest;
use HaakCo\Custd\Admin\SiteDomain\SitePostmasterReadingRequest;
use HaakCo\Custd\Admin\SiteDomain\SitePostmasterSummary;
use HaakCo\Custd\Admin\SiteDomain\SiteAlertDestination;
use HaakCo\Custd\Admin\SiteDomain\SiteAlertDestinationList;
use HaakCo\Custd\Admin\SiteDomain\SiteAlertDestinationRequest;
use HaakCo\Custd\Admin\SiteDomain\SiteBrowserCollector;
use HaakCo\Custd\Admin\SiteDomain\SiteBrowserCollectorRequest;
use HaakCo\Custd\Admin\SiteDomain\SiteCheckMode;
use HaakCo\Custd\Admin\SiteDomain\SiteDNSCheck;
use HaakCo\Custd\Admin\SiteDomain\SiteDNSExpectationList;
use HaakCo\Custd\Admin\SiteDomain\SiteDNSExpectationsRequest;
use HaakCo\Custd\Admin\SiteDomain\SiteDNSHistory;
use HaakCo\Custd\Admin\SiteDomain\SiteDomain;
use HaakCo\Custd\Admin\SiteDomain\SiteDomainList;
use HaakCo\Custd\Admin\SiteDomain\UpdateSiteDomainSettingsRequest;
use HaakCo\Custd\Admin\SiteDomain\SiteExternalFindingsSyncRequest;
use HaakCo\Custd\Admin\SiteDomain\SiteExternalFindingsSyncResponse;
use HaakCo\Custd\Admin\SiteDomain\SiteFindingImpact;
use HaakCo\Custd\Admin\SiteDomain\SiteFindingList;
use HaakCo\Custd\Admin\SiteDomain\SiteFindingState;
use HaakCo\Custd\Admin\SiteDomain\SiteFindingDismissal;
use HaakCo\Custd\Admin\SiteDomain\SiteFindingDismissalList;
use HaakCo\Custd\Admin\SiteDomain\SiteFindingDismissalRequest;
use HaakCo\Custd\Admin\SiteDomain\SiteHttpExpectations;
use HaakCo\Custd\Admin\SiteDomain\SiteIncident;
use HaakCo\Custd\Admin\SiteDomain\SiteIncidentList;
use HaakCo\Custd\Admin\SiteDomain\SiteIndexNowState;
use HaakCo\Custd\Admin\SiteDomain\SiteIndexNowSubmission;
use HaakCo\Custd\Admin\SiteDomain\SiteSearchAccount;
use HaakCo\Custd\Admin\SiteDomain\SiteSearchConnection;
use HaakCo\Custd\Admin\SiteDomain\SiteSearchPerformance;
use HaakCo\Custd\Admin\SiteDomain\SiteSearchProvider;
use HaakCo\Custd\Admin\SiteDomain\SiteReport;
use HaakCo\Custd\Admin\SiteDomain\SiteProbeList;
use HaakCo\Custd\Admin\SiteDomain\SiteProbeSpec;
use HaakCo\Custd\Admin\SiteDomain\SiteReportShareRequest;
use HaakCo\Custd\Admin\SiteDomain\SiteReportShareCreated;
use HaakCo\Custd\Admin\SiteDomain\SiteReportShareList;
use HaakCo\Custd\Admin\SiteDomain\SiteUptimeHistory;
use HaakCo\Custd\Admin\SiteDomain\SiteLighthouseHistory;
use HaakCo\Custd\Admin\SiteDomain\SitePageCheckRequest;
use HaakCo\Custd\Admin\SiteDomain\SitePageCheckResponse;
use HaakCo\Custd\Admin\SiteDomain\SitePageFacts;
use HaakCo\Custd\Admin\SiteDomain\SitePageSearchQueries;
use HaakCo\Custd\Admin\SiteDomain\SiteInsightsTasks;
use HaakCo\Custd\Admin\SiteDomain\SitePageRecheck;
use HaakCo\Custd\Admin\SiteDomain\SitePageRecheckList;
use HaakCo\Custd\Admin\SiteDomain\SiteProjectContext;
use HaakCo\Custd\Admin\SiteDomain\SiteProjectContextRequest;
use HaakCo\Custd\Admin\SiteDomain\SiteRobotsTestRequest;
use HaakCo\Custd\Admin\SiteDomain\SiteRobotsTestResult;
use HaakCo\Custd\Admin\SiteDomain\SiteSearchDimension;
use HaakCo\Custd\Admin\SiteDomain\SiteSearchInspection;
use HaakCo\Custd\Admin\SiteDomain\SiteSearchInspectionList;
use HaakCo\Custd\Admin\SiteDomain\SiteSearchRowPage;
use HaakCo\Custd\Admin\SiteDomain\SiteSearchSitemapInspections;
use HaakCo\Custd\Admin\SiteDomain\SiteSearchValue;
use HaakCo\Custd\Admin\SiteDomain\SiteObservedWording;
use HaakCo\Custd\Admin\SiteDomain\SiteWordingCompare;
use HaakCo\Custd\Admin\SiteDomain\SiteWordingCompareRequest;
use HaakCo\Custd\Admin\SiteDomain\SiteReportTemplate;
use HaakCo\Custd\Admin\SiteDomain\SiteRegistrationHistory;
use HaakCo\Custd\Admin\SiteDomain\SiteDomainMove;
use HaakCo\Custd\Admin\SiteDomain\SiteDomainMoveList;
use HaakCo\Custd\Admin\SiteDomain\StartSiteDomainMoveRequest;
use HaakCo\Custd\Admin\SiteDomain\ExtendSiteDomainMoveRequest;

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

    private const COLLECTION = SiteDomainHttp::COLLECTION;

    private readonly SiteDomainHttp $http;

    public function __construct(string $baseUrl, string|callable $token, ?callable $transport = null)
    {
        $this->http = new SiteDomainHttp($baseUrl, $token, $transport);
    }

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

    /** Read the state of every Site Insights scheduled task. System administrators only. */
    public function getSiteInsightsTasks(): SiteInsightsTasks
    {
        return SiteInsightsTasks::fromPayload($this->send('GET', '/admin/site-insights/tasks', [], null));
    }

    /** Claim a host for a site. The result carries the verification instructions. */
    public function create(CreateSiteDomainRequest $request, ?string $companySlug = null): SiteDomain
    {
        return SiteDomain::fromPayload(
            $this->send('POST', self::COLLECTION, [], $companySlug, $request->serialise())
        );
    }

    /**
     * List one Site's domains, or with null every Site's in one request; each domain names its
     * siteUuid. A site-bound credential (site_domains.manage) always gets only its own Site's
     * domains; naming another Site is refused as not found.
     */
    public function list(?string $siteUuid = null, ?string $companySlug = null): SiteDomainList
    {
        return SiteDomainList::fromPayload(
            $this->send('GET', self::COLLECTION, SiteDomainHttp::siteQuery($siteUuid), $companySlug)
        );
    }

    public function get(string $domainUuid, ?string $companySlug = null): SiteDomain
    {
        return SiteDomain::fromPayload($this->send('GET', self::item($domainUuid), [], $companySlug));
    }

    /**
     * Check the DNS record or well-known file now. An unproven domain comes back
     * with ownership->verified false and the reason in lastCheckFailure.
     */
    public function verify(string $domainUuid, ?string $companySlug = null): SiteDomain
    {
        return SiteDomain::fromPayload($this->send('POST', self::item($domainUuid) . '/verify', [], $companySlug));
    }

    /** Update how Custd watches this domain and whether it is canonical or temporary. */
    public function updateSettings(
        string $domainUuid,
        UpdateSiteDomainSettingsRequest $request,
        ?string $companySlug = null,
    ): SiteDomain {
        return SiteDomain::fromPayload(
            $this->send('PUT', self::item($domainUuid) . '/settings', [], $companySlug, $request->serialise())
        );
    }

    /**
     * Attest that this credential has proven the tenant controls the domain, which verifies it
     * (ownership->verifiedBy "attested") and its subdomains; a repeat refreshes the time. Only a
     * site-bound credential holding site_domains.attest may attest, and only its own Site's
     * domains: any other caller gets 403, another Site's domain 404.
     */
    public function attest(string $domainUuid, ?string $companySlug = null): SiteDomain
    {
        return SiteDomain::fromPayload($this->send('POST', self::item($domainUuid) . '/attestation', [], $companySlug));
    }

    /** Converge the browser collector of the verified domain owned by this Site credential. */
    public function convergeBrowserCollector(string $domainUuid, SiteBrowserCollectorRequest $request): SiteBrowserCollector
    {
        return SiteBrowserCollector::fromPayload(
            $this->send('PUT', self::item($domainUuid) . '/browser-collector', [], null, $request->serialise())
        );
    }

    /** Withdraw this credential's attestation; the domain stays verified only by its own proof or a verified parent. */
    public function unattest(string $domainUuid, ?string $companySlug = null): SiteDomain
    {
        return SiteDomain::fromPayload($this->send('DELETE', self::item($domainUuid) . '/attestation', [], $companySlug));
    }

    /**
     * Ask for the domain to be audited on the scheduler's next tick. An
     * unverified domain throws AdminProblemException whose problem code is
     * {@see self::NOT_VERIFIED_CODE}.
     */
    public function requestAudit(string $domainUuid, ?string $companySlug = null): SiteDomain
    {
        return SiteDomain::fromPayload($this->send('POST', self::item($domainUuid) . '/audit', [], $companySlug));
    }

    /**
     * List a domain's findings; the server defaults to open findings when state is null.
     *
     * @param SiteFindingState::*|null $state
     */
    public function listFindings(
        string $domainUuid,
        ?string $state = null,
        ?string $companySlug = null,
    ): SiteFindingList {
        $query = $state === null ? [] : ['state' => $state];

        return SiteFindingList::fromPayload(
            $this->send('GET', self::item($domainUuid) . '/findings', $query, $companySlug)
        );
    }

    /** Replaces the active external findings reported for a domain by one reporter. */
    public function syncExternalFindings(
        string $domainUuid,
        SiteExternalFindingsSyncRequest $request,
        ?string $companySlug = null,
    ): SiteExternalFindingsSyncResponse {
        return SiteExternalFindingsSyncResponse::fromPayload(
            $this->send('PUT', self::item($domainUuid) . '/external-findings', [], $companySlug, $request->toPayload())
        );
    }

    /**
     * Choose how a domain is checked. It works before verification too, so a
     * consumer can pause a domain before its first check.
     *
     * @param SiteCheckMode::* $mode
     */
    public function setCheckMode(
        string $domainUuid,
        string $mode,
        ?string $companySlug = null,
        ?SiteHttpExpectations $httpExpectations = null,
    ): SiteDomain {
        $body = ['mode' => $mode];
        if ($httpExpectations !== null) {
            $body['httpExpectations'] = $httpExpectations->toPayload();
        }

        return SiteDomain::fromPayload(
            $this->send('PUT', self::item($domainUuid) . '/checks', [], $companySlug, $body)
        );
    }

    /**
     * Read where a Site's finding and outage alerts go. A site-bound credential may pass null for
     * its own Site.
     */
    public function getAlertDestination(?string $siteUuid = null, ?string $companySlug = null): SiteAlertDestination
    {
        return SiteAlertDestination::fromPayload(
            $this->send('GET', self::COLLECTION . '/alert-destination', SiteDomainHttp::siteQuery($siteUuid), $companySlug)
        );
    }

    /** List every Site's alert recipients and who its error alerts reach. */
    public function listAlertDestinations(?string $companySlug = null): SiteAlertDestinationList
    {
        return SiteAlertDestinationList::fromPayload(
            $this->send('GET', self::COLLECTION . '/alert-destinations', [], $companySlug)
        );
    }

    /**
     * Email a Site's alerts to the named company members instead of the tenant's destinations, so a
     * reseller can alert the member who looks after the site; an empty list sends them back to the
     * tenant's. A UUID that is not a current member is refused with alert_member_unknown.
     */
    public function setAlertDestination(
        ?string $siteUuid,
        SiteAlertDestinationRequest $request,
        ?string $companySlug = null
    ): SiteAlertDestination {
        return SiteAlertDestination::fromPayload($this->send(
            'PUT',
            self::COLLECTION . '/alert-destination',
            SiteDomainHttp::siteQuery($siteUuid),
            $companySlug,
            $request->serialise()
        ));
    }

    /** List a domain's recent outages, newest first (at most twenty). */
    public function listIncidents(string $domainUuid, ?string $companySlug = null): SiteIncidentList
    {
        return SiteIncidentList::fromPayload(
            $this->send('GET', self::item($domainUuid) . '/incidents', [], $companySlug)
        );
    }

    /** Record acknowledgment of an open uptime incident. */
    public function acknowledgeIncident(string $domainUuid, string $incidentUuid, ?string $companySlug = null): SiteIncident
    {
        return SiteIncident::fromPayload(
            $this->send('POST', self::item($domainUuid) . '/incidents/' . rawurlencode($incidentUuid) . '/acknowledgment', [], $companySlug)
        );
    }

    /** Queue an uptime check for a verified domain with active checks. The route answers 202 with the domain. */
    public function requestUptimeCheck(string $domainUuid, ?string $companySlug = null): SiteDomain
    {
        return SiteDomain::fromPayload($this->send('POST', self::item($domainUuid) . '/uptime-check', [], $companySlug));
    }

    /** Read a domain's DNS check state and its last completed reading. */
    public function getDNSCheck(string $domainUuid, ?string $companySlug = null): SiteDNSCheck
    {
        return SiteDNSCheck::fromPayload($this->send('GET', self::item($domainUuid) . '/dns-check', [], $companySlug));
    }

    /** Queue a DNS check; the route answers 202. Read the result with getDNSCheck(). */
    public function requestDNSCheck(string $domainUuid, ?string $companySlug = null): SiteDNSCheck
    {
        return SiteDNSCheck::fromPayload($this->send('POST', self::item($domainUuid) . '/dns-check', [], $companySlug));
    }

    /** Read the records the domain should publish and whether each does. */
    public function listDNSExpectations(string $domainUuid, ?string $companySlug = null): SiteDNSExpectationList
    {
        return SiteDNSExpectationList::fromPayload(
            $this->send('GET', self::item($domainUuid) . '/dns-expectations', [], $companySlug)
        );
    }

    /** Replace the records the domain should publish. An empty list removes them all. */
    public function setDNSExpectations(
        string $domainUuid,
        SiteDNSExpectationsRequest $request,
        ?string $companySlug = null,
    ): SiteDNSExpectationList {
        return SiteDNSExpectationList::fromPayload(
            $this->send('PUT', self::item($domainUuid) . '/dns-expectations', [], $companySlug, $request->toPayload())
        );
    }

    /** Read how the domain's records have changed, newest first. */
    public function listDNSHistory(string $domainUuid, ?string $companySlug = null): SiteDNSHistory
    {
        return SiteDNSHistory::fromPayload($this->send('GET', self::item($domainUuid) . '/dns-history', [], $companySlug));
    }

    /** Read change-only RDAP registration readings for a domain, newest first. */
    public function getRegistrationHistory(string $domainUuid, ?string $companySlug = null): SiteRegistrationHistory
    {
        return SiteRegistrationHistory::fromPayload(
            $this->send('GET', self::item($domainUuid) . '/registration-history', [], $companySlug)
        );
    }

    /** List a domain's move workflows, newest first. */
    public function listDomainMoves(string $domainUuid, ?string $companySlug = null): SiteDomainMoveList
    {
        return SiteDomainMoveList::fromPayload($this->send('GET', self::item($domainUuid) . '/moves', [], $companySlug));
    }

    /** Start tracking a move-in, move-out, or nameserver change. */
    public function startDomainMove(
        string $domainUuid,
        StartSiteDomainMoveRequest $request,
        ?string $companySlug = null,
    ): SiteDomainMove {
        return SiteDomainMove::fromPayload(
            $this->send('POST', self::item($domainUuid) . '/moves', [], $companySlug, $request->toPayload())
        );
    }

    /** Read one move workflow by UUID. */
    public function getDomainMove(string $domainUuid, string $moveUuid, ?string $companySlug = null): SiteDomainMove
    {
        return SiteDomainMove::fromPayload(
            $this->send('GET', self::item($domainUuid) . '/moves/' . rawurlencode($moveUuid), [], $companySlug)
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
            $this->send(
                'POST',
                self::item($domainUuid) . '/moves/' . rawurlencode($moveUuid) . '/extend',
                [],
                $companySlug,
                $request->toPayload(),
            )
        );
    }

    /** Cancel an active move workflow. */
    public function cancelDomainMove(string $domainUuid, string $moveUuid, ?string $companySlug = null): SiteDomainMove
    {
        return SiteDomainMove::fromPayload(
            $this->send('POST', self::item($domainUuid) . '/moves/' . rawurlencode($moveUuid) . '/cancel', [], $companySlug)
        );
    }

    /** Read what receivers reported about mail sent as the domain. */
    public function getDMARCReports(string $domainUuid, ?string $companySlug = null): SiteDMARCReports
    {
        return SiteDMARCReports::fromPayload($this->send('GET', self::item($domainUuid) . '/dmarc-reports', [], $companySlug));
    }

    /** Keep one report. The same one again changes nothing; a different one under its key is refused (409). */
    public function addDMARCReport(
        string $domainUuid,
        SiteDMARCReportRequest $request,
        ?string $companySlug = null,
    ): SiteDMARCReports {
        return SiteDMARCReports::fromPayload(
            $this->send('POST', self::item($domainUuid) . '/dmarc-reports', [], $companySlug, $request->toPayload())
        );
    }

    /** Read mail complaint summaries kept for a domain over the last 90 days. */
    public function getMailComplaints(string $domainUuid, ?string $companySlug = null): SiteMailComplaints
    {
        return SiteMailComplaints::fromPayload(
            $this->send('GET', self::item($domainUuid) . '/mail-complaints', [], $companySlug)
        );
    }

    /** Keep one mail complaint summary report; sending it again changes nothing. A conflict under the same key is refused (409). */
    public function addMailComplaint(
        string $domainUuid,
        SiteMailComplaintRequest $request,
        ?string $companySlug = null,
    ): SiteMailComplaints {
        return SiteMailComplaints::fromPayload(
            $this->send('POST', self::item($domainUuid) . '/mail-complaints', [], $companySlug, $request->toPayload())
        );
    }

    /** Read Google Postmaster Tools spam-rate summary and freshness for a domain. */
    public function getMailPostmaster(string $domainUuid, ?string $companySlug = null): SitePostmasterSummary
    {
        return SitePostmasterSummary::fromPayload(
            $this->send('GET', self::item($domainUuid) . '/mail-postmaster', [], $companySlug)
        );
    }

    /** Record one daily Google Postmaster Tools spam-rate reading for a domain. */
    public function addMailPostmasterReading(
        string $domainUuid,
        SitePostmasterReadingRequest $request,
        ?string $companySlug = null,
    ): SitePostmasterSummary {
        return SitePostmasterSummary::fromPayload(
            $this->send('POST', self::item($domainUuid) . '/mail-postmaster', [], $companySlug, $request->toPayload())
        );
    }

    /** Read the domain's sending addresses and the latest check of them and its mail servers. */
    public function getMailCheck(string $domainUuid, ?string $companySlug = null): SiteMailCheck
    {
        return SiteMailCheck::fromPayload($this->send('GET', self::item($domainUuid) . '/mail-check', [], $companySlug));
    }

    /** Queue a mail check; the route answers 202. Read the result with getMailCheck(). No mail is sent. */
    public function requestMailCheck(string $domainUuid, ?string $companySlug = null): SiteMailCheck
    {
        return SiteMailCheck::fromPayload($this->send('POST', self::item($domainUuid) . '/mail-check', [], $companySlug));
    }

    /** Replace the addresses the domain sends mail from and queue a check. An empty list removes them all. */
    public function setMailSenders(
        string $domainUuid,
        SiteMailSendersRequest $request,
        ?string $companySlug = null,
    ): SiteMailCheck {
        return SiteMailCheck::fromPayload(
            $this->send('PUT', self::item($domainUuid) . '/mail-senders', [], $companySlug, $request->toPayload())
        );
    }

    public function listFindingDismissals(string $domainUuid, ?string $companySlug = null): SiteFindingDismissalList
    {
        return SiteFindingDismissalList::fromPayload(
            $this->send('GET', self::item($domainUuid) . '/finding-dismissals', [], $companySlug)
        );
    }

    /** Dismiss an observed audit finding's rule, or its URL, with a reason. */
    public function dismissFinding(string $domainUuid, SiteFindingDismissalRequest $request, ?string $companySlug = null): SiteFindingDismissal
    {
        return SiteFindingDismissal::fromPayload(
            $this->send('POST', self::item($domainUuid) . '/finding-dismissals', [], $companySlug, $request->serialise())
        );
    }

    /** Restore a dismissed finding to active reporting if it is still observed. */
    public function restoreFinding(string $domainUuid, string $dismissalUuid, ?string $companySlug = null): void
    {
        $this->http->sendNoContent('DELETE', self::item($domainUuid) . '/finding-dismissals/' . rawurlencode($dismissalUuid), [], $companySlug);
    }

    /** Read which search providers this deployment can import from, and the Google service account to add. */
    public function getSearchAccount(?string $companySlug = null): SiteSearchAccount
    {
        return SiteSearchAccount::fromPayload(
            $this->send('GET', self::COLLECTION . '/search-account', [], $companySlug)
        );
    }

    /**
     * Read a domain's imported search numbers over the last $days days (1..90); null lets the server
     * default to 28. $includeAllQueries keeps URL-shaped and brand-navigational queries.
     */
    public function getSearchPerformance(
        string $domainUuid,
        ?int $days = null,
        ?string $companySlug = null,
        bool $includeAllQueries = false,
    ): SiteSearchPerformance {
        $query = $days === null ? [] : ['days' => (string) $days];
        if ($includeAllQueries) {
            $query['includeAllQueries'] = 'true';
        }

        return SiteSearchPerformance::fromPayload(
            $this->send('GET', self::item($domainUuid) . '/search', $query, $companySlug)
        );
    }

    /**
     * Connect a domain to a search provider, or replace its property or key. $property is
     * "sc-domain:example.com" or a URL prefix for Google, and a URL prefix ending in "/" for Bing.
     * $apiKey is Bing only, write-only and never returned. A deployment without an account or key
     * for the provider throws AdminProblemException with {@see self::SEARCH_NOT_CONFIGURED_CODE}.
     *
     * @param SiteSearchProvider::* $provider
     */
    public function connectSearch(
        string $domainUuid,
        string $provider,
        string $property,
        #[\SensitiveParameter] ?string $apiKey = null,
        ?string $companySlug = null,
    ): SiteSearchConnection {
        $body = ['property' => $property];
        if ($apiKey !== null && $apiKey !== '') {
            $body['apiKey'] = $apiKey;
        }

        return SiteSearchConnection::fromPayload(
            $this->send('PUT', self::searchConnection($domainUuid, $provider), [], $companySlug, $body)
        );
    }

    /**
     * Remove a provider connection and the numbers imported through it. A provider that is not
     * connected throws AdminProblemException with {@see self::SEARCH_CONNECTION_NOT_FOUND_CODE}.
     *
     * @param SiteSearchProvider::* $provider
     */
    public function disconnectSearch(
        string $domainUuid,
        string $provider,
        ?string $companySlug = null,
    ): void {
        $this->http->sendNoContent('DELETE', self::searchConnection($domainUuid, $provider), [], $companySlug);
    }

    /**
     * Import a failing search connection again now instead of waiting for its retry. A connection
     * that is not failing throws AdminProblemException with {@see self::SEARCH_RETRY_NOT_FAILING_CODE};
     * reconnect a revoked one with connectSearch().
     *
     * @param SiteSearchProvider::* $provider
     */
    public function retrySearch(
        string $domainUuid,
        string $provider,
        ?string $companySlug = null,
    ): SiteSearchConnection {
        return SiteSearchConnection::fromPayload(
            $this->send('POST', self::searchConnection($domainUuid, $provider) . '/retry', [], $companySlug)
        );
    }

    /**
     * Page through one dimension of a domain's imported search rows. Null arguments let the server
     * default to the query dimension, every provider, 28 days, offset 0 and 100 rows (limit 1..1000).
     * $includeAllQueries keeps URL-shaped and brand-navigational queries.
     *
     * @param SiteSearchDimension::*|null $dimension
     * @param SiteSearchProvider::*|null $provider
     */
    public function listSearchRows(
        string $domainUuid,
        ?string $dimension = null,
        ?string $provider = null,
        ?int $days = null,
        ?int $offset = null,
        ?int $limit = null,
        ?string $companySlug = null,
        bool $includeAllQueries = false,
    ): SiteSearchRowPage {
        $query = array_filter([
            'dimension' => $dimension,
            'provider' => $provider,
            'days' => $days === null ? null : (string) $days,
            'offset' => $offset === null ? null : (string) $offset,
            'limit' => $limit === null ? null : (string) $limit,
            'includeAllQueries' => $includeAllQueries ? 'true' : null,
        ], static fn (?string $value): bool => $value !== null);

        return SiteSearchRowPage::fromPayload(
            $this->send('GET', self::item($domainUuid) . '/search/rows', $query, $companySlug)
        );
    }

    /** List a domain's latest Google URL inspections and the tenant's use of its daily limit. */
    public function listSearchInspections(string $domainUuid, ?string $companySlug = null): SiteSearchInspectionList
    {
        return SiteSearchInspectionList::fromPayload(
            $this->send('GET', self::item($domainUuid) . '/search/inspections', [], $companySlug)
        );
    }

    /**
     * Queue a Google URL Inspection of $url (on the domain's host); the route answers 202 and the
     * scheduler asks Google on its next tick. Refusals carry {@see self::SEARCH_INSPECTION_URL_INVALID_CODE},
     * {@see self::SEARCH_INSPECTION_NOT_CONNECTED_CODE} or {@see self::SEARCH_INSPECTION_LIMIT_CODE}.
     */
    public function requestSearchInspection(string $domainUuid, string $url, ?string $companySlug = null): SiteSearchInspection
    {
        return SiteSearchInspection::fromPayload(
            $this->send('POST', self::item($domainUuid) . '/search/inspections', [], $companySlug, ['url' => $url])
        );
    }

    /** Queue inspections of the domain's known sitemap URLs, up to the tenant's remaining daily allowance. */
    public function requestSearchSitemapInspections(string $domainUuid, ?string $companySlug = null): SiteSearchSitemapInspections
    {
        return SiteSearchSitemapInspections::fromPayload(
            $this->send('POST', self::item($domainUuid) . '/search/inspections/sitemap', [], $companySlug)
        );
    }

    /**
     * Read what the latest audit or recheck read from one page of the domain. A page nothing has
     * read yet throws AdminProblemException with {@see self::PAGE_NOT_READ_CODE}; ask for a
     * requestPageRecheck().
     */
    public function getPageFacts(string $domainUuid, string $url, ?string $companySlug = null): SitePageFacts
    {
        return SitePageFacts::fromPayload(
            $this->send('GET', self::item($domainUuid) . '/page-facts', ['url' => $url], $companySlug)
        );
    }

    /**
     * Read the Search Console queries one page ranks for, title options built from them and the
     * domain's pages that could link to it; state says why the lists are empty.
     */
    public function getPageSearchQueries(string $domainUuid, string $url, ?string $companySlug = null): SitePageSearchQueries
    {
        return SitePageSearchQueries::fromPayload(
            $this->send('GET', self::item($domainUuid) . '/page-search-queries', ['url' => $url], $companySlug)
        );
    }

    /**
     * Queue one page of a verified domain to be checked again (202). A page already waiting comes
     * back as it is; a URL off the domain throws {@see self::PAGE_NOT_ON_DOMAIN_CODE} and the
     * hourly allowance {@see self::PAGE_RECHECK_LIMIT_CODE}.
     */
    public function requestPageRecheck(string $domainUuid, string $url, ?string $companySlug = null): SitePageRecheck
    {
        return SitePageRecheck::fromPayload(
            $this->send('POST', self::item($domainUuid) . '/page-rechecks', [], $companySlug, ['url' => $url])
        );
    }

    /** Read one page recheck; poll it until its state is checked or failed. */
    public function getPageRecheck(string $domainUuid, string $recheckUuid, ?string $companySlug = null): SitePageRecheck
    {
        return SitePageRecheck::fromPayload($this->send(
            'GET',
            self::item($domainUuid) . '/page-rechecks/' . rawurlencode($recheckUuid),
            [],
            $companySlug
        ));
    }

    /**
     * Read up to {@see self::PAGE_RECHECK_READ_LIMIT} of the domain's rechecks at once; an id that
     * is not one of the domain's is left out.
     *
     * @param list<string> $recheckUuids
     */
    public function listPageRechecks(string $domainUuid, array $recheckUuids, ?string $companySlug = null): SitePageRecheckList
    {
        return SitePageRecheckList::fromPayload($this->send(
            'GET',
            self::item($domainUuid) . '/page-rechecks',
            ['ids' => implode(',', $recheckUuids)],
            $companySlug
        ));
    }

    /**
     * Run the one-page checks on draft HTML before it is published, and the draft tools the request
     * asks for. Nothing is fetched or stored.
     */
    public function checkPage(
        string $domainUuid,
        SitePageCheckRequest $request,
        ?string $companySlug = null,
    ): SitePageCheckResponse {
        return SitePageCheckResponse::fromPayload(
            $this->send('POST', self::item($domainUuid) . '/page-check', [], $companySlug, $request->serialise())
        );
    }

    /** Measure how much wording two drafts share, as the near-duplicate rule does. Nothing is stored. */
    public function compareWording(
        string $domainUuid,
        SiteWordingCompareRequest $request,
        ?string $companySlug = null,
    ): SiteWordingCompare {
        return SiteWordingCompare::fromPayload(
            $this->send('POST', self::item($domainUuid) . '/wording-compare', [], $companySlug, $request->serialise())
        );
    }

    /** Compare the latest saved observations of two URLs on a verified domain. No pages are fetched. */
    public function comparePageWording(
        string $domainUuid,
        string $firstUrl,
        string $secondUrl,
        ?string $companySlug = null,
    ): SiteObservedWording {
        return SiteObservedWording::fromPayload(
            $this->send('GET', self::item($domainUuid) . '/page-wording', [
                'firstUrl' => $firstUrl,
                'secondUrl' => $secondUrl,
            ], $companySlug)
        );
    }

    /** Test a URL against a pasted robots.txt, or the domain's live file, by RFC 9309. */
    public function testRobots(
        string $domainUuid,
        SiteRobotsTestRequest $request,
        ?string $companySlug = null,
    ): SiteRobotsTestResult {
        return SiteRobotsTestResult::fromPayload(
            $this->send('POST', self::item($domainUuid) . '/robots-test', [], $companySlug, $request->serialise())
        );
    }

    /** Read a Site's brand names, competitors and markets. A site-bound credential may pass null for its own Site. */
    public function getProjectContext(?string $siteUuid = null, ?string $companySlug = null): SiteProjectContext
    {
        return SiteProjectContext::fromPayload(
            $this->send('GET', self::COLLECTION . '/project-context', SiteDomainHttp::siteQuery($siteUuid), $companySlug)
        );
    }

    /** Replace a Site's project context; empty lists clear it. A site-bound credential may pass null for its own Site. */
    public function setProjectContext(
        ?string $siteUuid,
        SiteProjectContextRequest $request,
        ?string $companySlug = null,
    ): SiteProjectContext {
        return SiteProjectContext::fromPayload($this->send(
            'PUT',
            self::COLLECTION . '/project-context',
            SiteDomainHttp::siteQuery($siteUuid),
            $companySlug,
            $request->serialise()
        ));
    }

    /** Read a domain's IndexNow setup, daily URL use and latest submissions. */
    public function getIndexNow(string $domainUuid, ?string $companySlug = null): SiteIndexNowState
    {
        return SiteIndexNowState::fromPayload($this->send('GET', self::indexNow($domainUuid), [], $companySlug));
    }

    /**
     * Enable IndexNow on a verified domain. Serve the returned key at keyLocation, then call
     * verifyIndexNow(). An unverified domain throws {@see self::INDEXNOW_DOMAIN_UNVERIFIED_CODE}.
     */
    public function enableIndexNow(string $domainUuid, ?string $companySlug = null): SiteIndexNowState
    {
        return SiteIndexNowState::fromPayload($this->send('PUT', self::indexNow($domainUuid), [], $companySlug));
    }

    /** Disable IndexNow and forget the key. The route returns 204 No Content. */
    public function disableIndexNow(string $domainUuid, ?string $companySlug = null): void
    {
        $this->http->sendNoContent('DELETE', self::indexNow($domainUuid), [], $companySlug);
    }

    /** Check the key file now. A failed check is not an error: it comes back in lastCheckFailure. */
    public function verifyIndexNow(string $domainUuid, ?string $companySlug = null): SiteIndexNowState
    {
        return SiteIndexNowState::fromPayload(
            $this->send('POST', self::indexNow($domainUuid) . '/verify', [], $companySlug)
        );
    }

    /**
     * Queue 1 to 100 changed URLs on the domain's host for IndexNow (202). Accepted means IndexNow
     * received them, not that they are indexed.
     *
     * @param list<string> $urls
     */
    public function submitIndexNow(string $domainUuid, array $urls, ?string $companySlug = null): SiteIndexNowSubmission
    {
        return SiteIndexNowSubmission::fromPayload($this->send(
            'POST',
            self::indexNow($domainUuid) . '/submissions',
            [],
            $companySlug,
            ['urls' => $urls]
        ));
    }

    /**
     * Read the client report without exposing private verification or connection details. $template
     * is a SiteReportTemplate value and $days the search window (1..90); null leaves the server's
     * full report over 28 days.
     *
     * @param SiteReportTemplate::*|null $template
     */
    public function getReport(
        string $domainUuid,
        ?string $companySlug = null,
        ?string $template = null,
        ?int $days = null,
    ): SiteReport {
        $query = SiteDomainHttp::query(['template' => $template, 'days' => $days]);

        return SiteReport::fromPayload($this->send('GET', self::item($domainUuid) . '/report', $query, $companySlug));
    }

    /** List a domain's saved reports, without their content. */
    public function listSavedReports(string $domainUuid, ?string $companySlug = null): SavedSiteReportList
    {
        return SavedSiteReportList::fromPayload($this->send('GET', self::savedReports($domainUuid), [], $companySlug));
    }

    /**
     * Build a report now and keep it under a name. A taken name throws {@see self::SAVED_REPORT_NAME_TAKEN_CODE}
     * and a full domain {@see self::SAVED_REPORT_LIMIT_CODE}.
     */
    public function saveReport(
        string $domainUuid,
        SavedSiteReportRequest $request,
        ?string $companySlug = null,
    ): SavedSiteReport {
        return SavedSiteReport::fromPayload(
            $this->send('POST', self::savedReports($domainUuid), [], $companySlug, $request->serialise())
        );
    }

    public function getSavedReport(string $domainUuid, string $reportUuid, ?string $companySlug = null): SavedSiteReport
    {
        return SavedSiteReport::fromPayload(
            $this->send('GET', self::savedReport($domainUuid, $reportUuid), [], $companySlug)
        );
    }

    /** Rename a saved report or change its template or days; its content is built again. */
    public function replaceSavedReport(
        string $domainUuid,
        string $reportUuid,
        SavedSiteReportRequest $request,
        ?string $companySlug = null,
    ): SavedSiteReport {
        return SavedSiteReport::fromPayload(
            $this->send('PUT', self::savedReport($domainUuid, $reportUuid), [], $companySlug, $request->serialise())
        );
    }

    /** Delete a saved report. The route returns 204 No Content. */
    public function deleteSavedReport(string $domainUuid, string $reportUuid, ?string $companySlug = null): void
    {
        $this->http->sendNoContent('DELETE', self::savedReport($domainUuid, $reportUuid), [], $companySlug);
    }

    /**
     * Page through the URLs the latest audit crawled. Null lets the server start at offset 0 with
     * SiteAuditPageList::DEFAULT_LIMIT rows (at most SiteAuditPageList::MAX_LIMIT).
     */
    public function listAuditPages(
        string $domainUuid,
        ?int $offset = null,
        ?int $limit = null,
        ?string $companySlug = null,
    ): SiteAuditPageList {
        $query = SiteDomainHttp::query(['offset' => $offset, 'limit' => $limit]);

        return SiteAuditPageList::fromPayload(
            $this->send('GET', self::item($domainUuid) . '/audit-pages', $query, $companySlug)
        );
    }

    /**
     * Compare the search numbers of a finding's page in the $days before and after it was fixed
     * (SiteFindingImpact::MIN_DAYS..MAX_DAYS; null uses DEFAULT_DAYS). An open finding comes back
     * with status open and no windows.
     */
    public function getFindingSearchImpact(
        string $domainUuid,
        string $findingUuid,
        ?int $days = null,
        ?string $companySlug = null,
    ): SiteFindingImpact {
        return SiteFindingImpact::fromPayload($this->send(
            'GET',
            self::item($domainUuid) . '/findings/' . rawurlencode($findingUuid) . '/search-impact',
            SiteDomainHttp::query(['days' => $days]),
            $companySlug
        ));
    }

    /**
     * Join the domain's search pages to 1 to SiteSearchValue::MAX_GOALS named analytics events over
     * the last $days days (null uses SiteSearchValue::DEFAULT_DAYS).
     *
     * @param list<string> $goals
     */
    public function getSearchValue(
        string $domainUuid,
        array $goals,
        ?int $days = null,
        ?string $companySlug = null,
    ): SiteSearchValue {
        $query = ['goal' => array_values($goals)] + SiteDomainHttp::query(['days' => $days]);

        return SiteSearchValue::fromPayload(
            $this->send('GET', self::item($domainUuid) . '/search-value', $query, $companySlug)
        );
    }

    /** Read which findings the latest audit raised, raised again and found fixed. */
    public function getAuditDelta(string $domainUuid, ?string $companySlug = null): SiteAuditDelta
    {
        return SiteAuditDelta::fromPayload($this->send('GET', self::item($domainUuid) . '/audit-delta', [], $companySlug));
    }

    /** Read uptime windows, ninety daily bars and hourly response times (responseDays: 1..90). */
    public function getUptimeHistory(string $domainUuid, ?int $responseDays = null, ?string $companySlug = null): SiteUptimeHistory
    {
        $query = $responseDays === null ? [] : ['responseDays' => (string) $responseDays];

        return SiteUptimeHistory::fromPayload(
            $this->send('GET', self::item($domainUuid) . '/uptime-history', $query, $companySlug)
        );
    }

    /**
     * Read scheduled desktop/mobile lab runs over 1..30 days; null uses the server's seven days. $url
     * names one of the domain's extra Lighthouse pages; null reads the home page.
     */
    public function getLighthouseHistory(
        string $domainUuid,
        ?int $days = null,
        ?string $companySlug = null,
        ?string $url = null,
    ): SiteLighthouseHistory {
        $query = SiteDomainHttp::query(['days' => $days, 'url' => $url]);

        return SiteLighthouseHistory::fromPayload(
            $this->send('GET', self::item($domainUuid) . '/lighthouse', $query, $companySlug)
        );
    }

    /** Read the extra pages Lighthouse measures besides the home page. */
    public function getLighthousePages(string $domainUuid, ?string $companySlug = null): SiteLighthousePages
    {
        return SiteLighthousePages::fromPayload($this->send('GET', self::lighthousePages($domainUuid), [], $companySlug));
    }

    /**
     * Replace the extra Lighthouse pages (at most SiteLighthousePages::MAX_EXTRA_PAGES); an empty list
     * clears them. A page off the host, or the home page, throws {@see self::LIGHTHOUSE_PAGE_NOT_EXTRA_CODE}.
     *
     * @param list<string> $urls
     */
    public function setLighthousePages(string $domainUuid, array $urls, ?string $companySlug = null): SiteLighthousePages
    {
        return SiteLighthousePages::fromPayload(
            $this->send('PUT', self::lighthousePages($domainUuid), [], $companySlug, ['urls' => array_values($urls)])
        );
    }

    /** Read the configured network probes and their latest results. */
    public function listProbes(string $domainUuid, ?string $companySlug = null): SiteProbeList
    {
        return SiteProbeList::fromPayload($this->send('GET', self::item($domainUuid) . '/probes', [], $companySlug));
    }

    /**
     * Replace the configured network probes. An empty list disables them.
     *
     * @param list<SiteProbeSpec> $probes
     */
    public function setProbes(string $domainUuid, array $probes, ?string $companySlug = null): SiteProbeList
    {
        $body = ['probes' => array_map(static fn (SiteProbeSpec $probe): array => $probe->toPayload(), $probes)];

        return SiteProbeList::fromPayload($this->send('PUT', self::item($domainUuid) . '/probes', [], $companySlug, $body));
    }

    /** List safe metadata for live report shares. Tokens are returned only on creation. */
    public function listReportShares(string $domainUuid, ?string $companySlug = null): SiteReportShareList
    {
        return SiteReportShareList::fromPayload(
            $this->send('GET', self::item($domainUuid) . '/report-shares', [], $companySlug)
        );
    }

    /**
     * Create an explicit public share of the live report, or of the saved report the request names.
     * Copy the token once; creation is never automatically retried.
     */
    public function createReportShare(
        string $domainUuid,
        SiteReportShareRequest $request,
        ?string $companySlug = null,
    ): SiteReportShareCreated {
        return SiteReportShareCreated::fromPayload(
            $this->send('POST', self::item($domainUuid) . '/report-shares', [], $companySlug, $request->serialise())
        );
    }

    /** Revoke a share; subsequent public reads fail. */
    public function revokeReportShare(string $domainUuid, string $shareUuid, ?string $companySlug = null): void
    {
        $this->http->sendNoContent('DELETE', self::item($domainUuid) . '/report-shares/' . rawurlencode($shareUuid), [], $companySlug);
    }

    /** Remove a domain and its findings. The route returns 204 No Content. */
    public function delete(string $domainUuid, ?string $companySlug = null): void
    {
        $this->http->sendNoContent('DELETE', self::item($domainUuid), [], $companySlug);
    }

    private static function item(string $domainUuid): string
    {
        return SiteDomainHttp::item($domainUuid);
    }

    private static function savedReports(string $domainUuid): string
    {
        return self::item($domainUuid) . '/saved-reports';
    }

    private static function savedReport(string $domainUuid, string $reportUuid): string
    {
        return self::savedReports($domainUuid) . '/' . rawurlencode($reportUuid);
    }

    private static function lighthousePages(string $domainUuid): string
    {
        return self::item($domainUuid) . '/lighthouse/pages';
    }

    private static function indexNow(string $domainUuid): string
    {
        return self::item($domainUuid) . '/indexnow';
    }

    private static function searchConnection(string $domainUuid, string $provider): string
    {
        return self::item($domainUuid) . '/search/' . $provider;
    }

    /**
     * @param array<string, string|list<string>> $query
     * @param array<string, mixed>|null $body
     */
    private function send(string $method, string $path, array $query, ?string $companySlug, ?array $body = null): \stdClass
    {
        return $this->http->send($method, $path, $query, $companySlug, $body);
    }
}

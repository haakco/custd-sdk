<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin;

use HaakCo\Custd\Admin\CampaignEmail\CampaignEmailRevision;
use HaakCo\Custd\Admin\CampaignEmail\CampaignEmailSignupForm;
use HaakCo\Custd\Admin\CampaignEmail\CampaignAudienceList;
use HaakCo\Custd\Admin\CampaignEmail\CampaignAudienceListCreateRequest;
use HaakCo\Custd\Admin\CampaignEmail\CampaignAudienceListResponse;
use HaakCo\Custd\Admin\CampaignEmail\CampaignAudienceSegment;
use HaakCo\Custd\Admin\CampaignEmail\CampaignAudienceSegmentDraft;
use HaakCo\Custd\Admin\CampaignEmail\CampaignAudienceSegmentList;
use HaakCo\Custd\Admin\CampaignEmail\CampaignContactCSVExport;
use HaakCo\Custd\Admin\CampaignEmail\CampaignContactCSVImport;
use HaakCo\Custd\Admin\CampaignEmail\CampaignContactCSVImportException;
use HaakCo\Custd\Admin\CampaignEmail\CampaignContactEvent;
use HaakCo\Custd\Admin\CampaignEmail\CampaignContactEventReceipt;
use HaakCo\Custd\Admin\CampaignEmail\CampaignContactField;
use HaakCo\Custd\Admin\CampaignEmail\CampaignContactFieldList;
use HaakCo\Custd\Admin\CampaignEmail\CampaignContactProfile;
use HaakCo\Custd\Admin\CampaignEmail\CampaignContactProfileDetail;
use HaakCo\Custd\Admin\CampaignEmail\CampaignContactProfileUpdate;
use HaakCo\Custd\Admin\CampaignEmail\CampaignJourney;
use HaakCo\Custd\Admin\CampaignEmail\CampaignJourneyDraft;
use HaakCo\Custd\Admin\CampaignEmail\CampaignJourneyList;
use HaakCo\Custd\Admin\CampaignEmail\CampaignJourneyRunRequest;
use HaakCo\Custd\Admin\CampaignEmail\CampaignLeadScoreFilter;
use HaakCo\Custd\Admin\CampaignEmail\CampaignMessageArchiveDetail;
use HaakCo\Custd\Admin\CampaignEmail\CampaignMessageArchiveEraseRequest;
use HaakCo\Custd\Admin\CampaignEmail\CampaignMessageArchiveEraseResponse;
use HaakCo\Custd\Admin\CampaignEmail\CampaignMessageArchiveFilter;
use HaakCo\Custd\Admin\CampaignEmail\CampaignMessageArchiveList;
use HaakCo\Custd\Admin\CampaignEmail\CampaignNewsletter;
use HaakCo\Custd\Admin\CampaignEmail\CampaignNewsletterList;
use HaakCo\Custd\Admin\CampaignEmail\CampaignNewsletterRequest;
use HaakCo\Custd\Admin\CampaignEmail\CampaignRunScheduleRequest;
use HaakCo\Custd\Admin\CampaignEmail\CampaignRunStatus;
use HaakCo\Custd\Admin\CampaignEmail\CampaignTrackingMetricsFilter;
use HaakCo\Custd\Admin\CampaignEmail\CampaignTrackingSettings;
use HaakCo\Custd\Admin\CampaignEmail\CampaignTrackingSettingsRequest;
use HaakCo\Custd\Admin\CampaignEmail\CampaignTrackingSummary;
use HaakCo\Custd\Admin\CampaignEmail\Confirmation;
use HaakCo\Custd\Admin\CampaignEmail\ContactLeadScoreList;
use HaakCo\Custd\Admin\CampaignEmail\CRMConnector;
use HaakCo\Custd\Admin\CampaignEmail\CRMConnectorList;
use HaakCo\Custd\Admin\CampaignEmail\CRMConnectorRequest;
use HaakCo\Custd\Admin\CampaignEmail\CRMSyncDelivery;
use HaakCo\Custd\Admin\CampaignEmail\CRMSyncDeliveryList;
use HaakCo\Custd\Admin\CampaignEmail\CRMSyncRequest;
use HaakCo\Custd\Admin\CampaignEmail\EmailAddressCheckRequest;
use HaakCo\Custd\Admin\CampaignEmail\EmailAddressCheckResponse;
use HaakCo\Custd\Admin\CampaignEmail\InboundEmailDomain;
use HaakCo\Custd\Admin\CampaignEmail\InboundEmailDomainCreateRequest;
use HaakCo\Custd\Admin\CampaignEmail\InboundEmailDomainList;
use HaakCo\Custd\Admin\CampaignEmail\InboundEmailEraseRequest;
use HaakCo\Custd\Admin\CampaignEmail\InboundEmailEraseResponse;
use HaakCo\Custd\Admin\CampaignEmail\LeadScoreRule;
use HaakCo\Custd\Admin\CampaignEmail\LeadScoreRuleList;
use HaakCo\Custd\Admin\CampaignEmail\LeadScoreRuleRequest;
use HaakCo\Custd\Admin\CampaignEmail\Permission;
use HaakCo\Custd\Admin\CampaignEmail\PublishCampaignEmailRevisionRequest;
use HaakCo\Custd\Admin\CampaignEmail\Recipient;
use HaakCo\Custd\Fields;
use HaakCo\Custd\MetadataRecorder;

/**
 * CampaignEmailClient publishes campaign email revisions, schedules and cancels runs, keeps recipient
 * permissions and builds email journeys.
 */
final class CampaignEmailClient
{
    private readonly ApiHttp $http;

    /** @param string|callable():string $token Bearer token, or a provider run per request. */
    public function __construct(string $baseUrl, string|callable $token, ?callable $transport = null)
    {
        $this->http = new ApiHttp($baseUrl, $token, $transport);
    }

    /** Read whether campaign signup is enabled for a company and its public form URL. */
    public function getSignupForm(string $companySlug): CampaignEmailSignupForm
    {
        return CampaignEmailSignupForm::fromPayload(
            $this->http->object('GET', self::signupFormPath($companySlug), [], null)
        );
    }

    /** Enable or disable the company's public campaign signup form. */
    public function setSignupForm(string $companySlug, bool $enabled): CampaignEmailSignupForm
    {
        return CampaignEmailSignupForm::fromPayload(
            $this->http->object('PUT', self::signupFormPath($companySlug), [], ['enabled' => $enabled])
        );
    }

    /** List the tenant's named campaign audience lists. */
    public function listAudienceLists(string $companySlug): CampaignAudienceListResponse
    {
        return CampaignAudienceListResponse::fromPayload(
            $this->http->object('GET', self::audienceListsPath($companySlug), [], null)
        );
    }

    /** Create a named campaign audience list for a tenant. */
    public function createAudienceList(
        string $companySlug,
        CampaignAudienceListCreateRequest $request,
    ): CampaignAudienceList {
        return CampaignAudienceList::fromPayload(
            $this->http->object('POST', self::audienceListsPath($companySlug), [], $request->serialise())
        );
    }

    /** Import a CSV atomically without changing campaign email consent. */
    public function importContactsCSV(string $companySlug, string $content): CampaignContactCSVImport
    {
        $response = $this->http->exchange('POST', self::contactsPath($companySlug) . '/import', $content, ['Content-Type' => 'text/csv']);
        if ($response['status'] === 422) {
            $payload = json_decode($response['body']);
            if ($payload instanceof \stdClass && isset($payload->refusals)) {
                MetadataRecorder::capture($response['headers']);
                throw new CampaignContactCSVImportException(
                    CampaignContactCSVImport::fromPayload($payload),
                    $response['headers'][MetadataRecorder::REQUEST_ID_HEADER] ?? '',
                );
            }
        }

        return CampaignContactCSVImport::fromPayload(
            Fields::jsonObject(json_decode(Http::successBody($response) ?? '', flags: JSON_THROW_ON_ERROR), 'campaign contact CSV import'),
        );
    }

    /** Read a CSV page. Pass its nextAfter cursor to fetch the next page. */
    public function exportContactsCSV(string $companySlug, ?string $after = null): CampaignContactCSVExport
    {
        $path = ApiHttp::withQuery(self::contactsPath($companySlug) . '/export', ['after' => $after]);
        $response = $this->http->exchange('GET', $path, null, ['Accept' => 'text/csv']);

        return new CampaignContactCSVExport(Http::successBody($response) ?? '', $response['headers']['x-custd-next-cursor'] ?? null);
    }

    /** List the company's saved audience segments. */
    public function listAudienceSegments(string $companySlug): CampaignAudienceSegmentList
    {
        return CampaignAudienceSegmentList::fromPayload(
            $this->http->object('GET', self::contactsPath($companySlug) . '/segments'),
        );
    }

    /** Create a segment using typed contact predicates. */
    public function createAudienceSegment(string $companySlug, CampaignAudienceSegmentDraft $request): CampaignAudienceSegment
    {
        return CampaignAudienceSegment::fromPayload(
            $this->http->object('POST', self::contactsPath($companySlug) . '/segments', [], $request->serialise()),
        );
    }

    /** List a company's typed contact fields. */
    public function listContactFields(string $companySlug): CampaignContactFieldList
    {
        return CampaignContactFieldList::fromPayload(
            $this->http->object('GET', self::contactsPath($companySlug) . '/fields', [], null)
        );
    }

    /** Create a typed contact field. */
    public function createContactField(string $companySlug, CampaignContactField $request): CampaignContactField
    {
        return CampaignContactField::fromPayload(
            $this->http->object('POST', self::contactsPath($companySlug) . '/fields', [], $request->serialise())
        );
    }

    /** Save supplied contact fields without changing campaign email consent. */
    public function upsertContactProfile(
        string $companySlug,
        CampaignContactProfileUpdate $request,
    ): CampaignContactProfile {
        return CampaignContactProfile::fromPayload(
            $this->http->object('PUT', self::contactsPath($companySlug), [], $request->serialise())
        );
    }

    /** Read a company-owned contact profile and its typed values. */
    public function getContactProfile(string $companySlug, string $profileId): CampaignContactProfileDetail
    {
        return CampaignContactProfileDetail::fromPayload(
            $this->http->object('GET', self::contactsPath($companySlug) . '/profiles/' . rawurlencode($profileId), [], null)
        );
    }

    /**
     * Read an exact email campaign artifact revision.
     */
    public function getRevision(string $revision, ?string $companySlug = null): CampaignEmailRevision
    {
        return CampaignEmailRevision::fromPayload($this->http->object('GET', '/api/v1/admin/campaign-email-revisions/' . rawurlencode($revision), ['companySlug' => $companySlug], null));
    }

    /** @param array<string, string> $slots */
    public function previewRevision(string $revision, array $slots, ?string $companySlug = null): CampaignEmailRenderResult
    {
        return CampaignEmailRenderResult::fromPayload((array) $this->http->object('POST', '/api/v1/admin/campaign-email-revisions/' . rawurlencode($revision) . '/preview', ['companySlug' => $companySlug], ['slots' => (object) $slots]));
    }

    /**
     * Publish a trusted-build email campaign artifact.
     */
    public function publishRevision(PublishCampaignEmailRevisionRequest $request, ?string $companySlug = null): CampaignEmailRevision
    {
        return CampaignEmailRevision::fromPayload($this->http->object('POST', '/api/v1/admin/campaign-email-revisions', ['companySlug' => $companySlug], $request->serialise()));
    }

    /**
     * Schedule a pinned campaign run.
     */
    public function scheduleRun(CampaignRunScheduleRequest $request, ?string $companySlug = null): CampaignRunStatus
    {
        return CampaignRunStatus::fromPayload($this->http->object('POST', '/api/v1/admin/campaign-email-runs', ['companySlug' => $companySlug], $request->serialise()));
    }

    /**
     * Inspect campaign run progress.
     */
    public function getRun(string $runId, ?string $companySlug = null): CampaignRunStatus
    {
        return CampaignRunStatus::fromPayload($this->http->object('GET', '/api/v1/admin/campaign-email-runs/' . rawurlencode($runId), ['companySlug' => $companySlug], null));
    }

    /**
     * Cancel pending campaign delivery.
     */
    public function cancelRun(string $runId, ?string $companySlug = null): CampaignRunStatus
    {
        return CampaignRunStatus::fromPayload($this->http->object('POST', '/api/v1/admin/campaign-email-runs/' . rawurlencode($runId) . '/cancel', ['companySlug' => $companySlug], null));
    }

    /**
     * Check current campaign email permission.
     */
    public function checkPermission(Recipient $request, ?string $companySlug = null): Permission
    {
        return Permission::fromPayload($this->http->object('POST', '/api/v1/admin/campaign-email-permissions/check', ['companySlug' => $companySlug], $request->serialise()));
    }

    /**
     * Record an existing verified campaign opt-in.
     */
    public function confirmPermission(Confirmation $request, ?string $companySlug = null): Permission
    {
        return Permission::fromPayload($this->http->object('POST', '/api/v1/admin/campaign-email-permissions/confirm', ['companySlug' => $companySlug], $request->serialise()));
    }

    /**
     * Withdraw permission to send campaign email.
     */
    public function withdrawPermission(Recipient $request, ?string $companySlug = null): Permission
    {
        return Permission::fromPayload($this->http->object('POST', '/api/v1/admin/campaign-email-permissions/withdraw', ['companySlug' => $companySlug], $request->serialise()));
    }

    /** List the company's latest newsletters, newest first. */
    public function listNewsletters(string $companySlug): CampaignNewsletterList
    {
        return CampaignNewsletterList::fromPayload($this->http->object('GET', self::newslettersPath($companySlug)));
    }

    /** Send a newsletter to the confirmed subscribers of a list or segment. */
    public function scheduleNewsletter(string $companySlug, CampaignNewsletterRequest $request): CampaignNewsletter
    {
        return CampaignNewsletter::fromPayload(
            $this->http->object('POST', self::newslettersPath($companySlug), [], $request->serialise()),
        );
    }

    /** Stop the emails that have not been handed over yet. */
    public function cancelNewsletter(string $companySlug, string $newsletterId): CampaignNewsletter
    {
        return CampaignNewsletter::fromPayload(
            $this->http->object('POST', self::newslettersPath($companySlug) . '/' . rawurlencode($newsletterId) . '/cancel'),
        );
    }

    /** List the company's email journeys and their results. */
    public function listJourneys(string $companySlug): CampaignJourneyList
    {
        return CampaignJourneyList::fromPayload($this->http->object('GET', self::journeysPath($companySlug)));
    }

    /** Add an email journey. It stays stopped until runJourney starts it. */
    public function createJourney(string $companySlug, CampaignJourneyDraft $request): CampaignJourney
    {
        return CampaignJourney::fromPayload(
            $this->http->object('POST', self::journeysPath($companySlug), [], $request->serialise()),
        );
    }

    /** Give an email journey a new version. */
    public function saveJourney(string $companySlug, string $journeyId, CampaignJourneyDraft $request): CampaignJourney
    {
        return CampaignJourney::fromPayload(
            $this->http->object('PUT', self::journeysPath($companySlug) . '/' . rawurlencode($journeyId), [], $request->serialise()),
        );
    }

    /** Start, resume or pause an email journey. */
    public function runJourney(string $companySlug, string $journeyId, CampaignJourneyRunRequest $request): CampaignJourney
    {
        return CampaignJourney::fromPayload(
            $this->http->object('PUT', self::journeysPath($companySlug) . '/' . rawurlencode($journeyId) . '/running', [], $request->serialise()),
        );
    }

    /**
     * Report what a contact did in your application. A client using a machine credential with
     * events.write can call it, and repeating an event ID is safe.
     */
    public function recordContactEvent(string $companySlug, CampaignContactEvent $request): CampaignContactEventReceipt
    {
        return CampaignContactEventReceipt::fromPayload(
            $this->http->object('POST', self::contactsPath($companySlug) . '/events', [], $request->serialise()),
        );
    }

    /** Check up to 50 campaign email addresses for syntax and DNS mail routes. */
    public function checkEmailAddresses(string $companySlug, EmailAddressCheckRequest $request): EmailAddressCheckResponse
    {
        return EmailAddressCheckResponse::fromPayload(
            $this->http->object('POST', self::addressChecksPath($companySlug), [], $request->serialise()),
        );
    }

    /** List registered inbound reply email domains for a company. */
    public function listInboundEmailDomains(string $companySlug): InboundEmailDomainList
    {
        return InboundEmailDomainList::fromPayload(
            $this->http->object('GET', self::inboundDomainsPath($companySlug)),
        );
    }

    /** Register an inbound reply email domain and obtain its DNS verification record. */
    public function createInboundEmailDomain(
        string $companySlug,
        InboundEmailDomainCreateRequest $request,
    ): InboundEmailDomain {
        return InboundEmailDomain::fromPayload(
            $this->http->object('POST', self::inboundDomainsPath($companySlug), [], $request->serialise()),
        );
    }

    /**
     * Verify an inbound reply email domain once a proven company domain covers it. Until then it returns the
     * domain unverified (`verifiedAt` null) with the company domain's `proofRecord` to publish; that is not an
     * error. A verified domain is never checked again.
     */
    public function verifyInboundEmailDomain(string $companySlug, string $domainId): InboundEmailDomain
    {
        return InboundEmailDomain::fromPayload(
            $this->http->object('POST', self::inboundDomainsPath($companySlug) . '/' . rawurlencode($domainId) . '/verify'),
        );
    }

    /** Revoke an inbound reply email domain so new inbound messages are no longer accepted. */
    public function revokeInboundEmailDomain(string $companySlug, string $domainId): void
    {
        $this->http->none('DELETE', self::inboundDomainsPath($companySlug) . '/' . rawurlencode($domainId));
    }

    /** Erase stored inbound email messages by message UUID or sender email. */
    public function eraseInboundEmailMessages(
        string $companySlug,
        InboundEmailEraseRequest $request,
    ): InboundEmailEraseResponse {
        return InboundEmailEraseResponse::fromPayload(
            $this->http->object('POST', self::inboundMessagesPath($companySlug) . '/erase', [], $request->serialise()),
        );
    }

    /** Read campaign email tracking and message archive settings. */
    public function getTrackingSettings(string $companySlug): CampaignTrackingSettings
    {
        return CampaignTrackingSettings::fromPayload(
            $this->http->object('GET', self::trackingSettingsPath($companySlug)),
        );
    }

    /** Update campaign email tracking and message archive settings. */
    public function updateTrackingSettings(
        string $companySlug,
        CampaignTrackingSettingsRequest $request,
    ): CampaignTrackingSettings {
        return CampaignTrackingSettings::fromPayload(
            $this->http->object('PUT', self::trackingSettingsPath($companySlug), [], $request->serialise()),
        );
    }

    /** Read open and click tracking metrics, separating human engagement from automated activity. */
    public function getTrackingMetrics(
        string $companySlug,
        ?CampaignTrackingMetricsFilter $filter = null,
    ): CampaignTrackingSummary {
        return CampaignTrackingSummary::fromPayload(
            $this->http->object('GET', self::trackingMetricsPath($companySlug), $filter?->toQuery() ?? []),
        );
    }

    /** List archived campaign email messages. */
    public function listMessageArchives(
        string $companySlug,
        ?CampaignMessageArchiveFilter $filter = null,
    ): CampaignMessageArchiveList {
        return CampaignMessageArchiveList::fromPayload(
            $this->http->object('GET', self::archivesPath($companySlug), $filter?->toQuery() ?? []),
        );
    }

    /** Read one archived campaign email message along with its decrypted HTML and plain-text bodies. */
    public function getMessageArchive(string $companySlug, string $deliveryUuid): CampaignMessageArchiveDetail
    {
        return CampaignMessageArchiveDetail::fromPayload(
            $this->http->object('GET', self::archivesPath($companySlug) . '/' . rawurlencode($deliveryUuid)),
        );
    }

    /** Erase archived campaign email messages matching a recipient email and/or delivery UUID. */
    public function eraseMessageArchives(
        string $companySlug,
        CampaignMessageArchiveEraseRequest $request,
    ): CampaignMessageArchiveEraseResponse {
        return CampaignMessageArchiveEraseResponse::fromPayload(
            $this->http->object('POST', self::archivesPath($companySlug) . '/erase', [], $request->serialise()),
        );
    }

    /** List campaign lead scoring rules for a company. */
    public function listLeadScoreRules(string $companySlug): LeadScoreRuleList
    {
        return LeadScoreRuleList::fromPayload(
            $this->http->object('GET', self::leadScoreRulesPath($companySlug)),
        );
    }

    /** Create an event or contact-field lead scoring rule. */
    public function createLeadScoreRule(string $companySlug, LeadScoreRuleRequest $request): LeadScoreRule
    {
        return LeadScoreRule::fromPayload(
            $this->http->object('POST', self::leadScoreRulesPath($companySlug), [], $request->serialise()),
        );
    }

    /** Update an existing campaign lead scoring rule. */
    public function updateLeadScoreRule(
        string $companySlug,
        string $ruleId,
        LeadScoreRuleRequest $request,
    ): LeadScoreRule {
        return LeadScoreRule::fromPayload(
            $this->http->object('PUT', self::leadScoreRulesPath($companySlug) . '/' . rawurlencode($ruleId), [], $request->serialise()),
        );
    }

    /** Delete a campaign lead scoring rule. */
    public function deleteLeadScoreRule(string $companySlug, string $ruleId): void
    {
        $this->http->none('DELETE', self::leadScoreRulesPath($companySlug) . '/' . rawurlencode($ruleId));
    }

    /** List materialized contact lead scores for a company. */
    public function listLeadScores(
        string $companySlug,
        ?CampaignLeadScoreFilter $filter = null,
    ): ContactLeadScoreList {
        return ContactLeadScoreList::fromPayload(
            $this->http->object('GET', self::leadScoresPath($companySlug), $filter?->toQuery() ?? []),
        );
    }

    /** List campaign CRM sync connectors for a company. */
    public function listCRMConnectors(string $companySlug): CRMConnectorList
    {
        return CRMConnectorList::fromPayload(
            $this->http->object('GET', self::crmConnectorsPath($companySlug)),
        );
    }

    /** Create a campaign CRM sync connector. */
    public function createCRMConnector(string $companySlug, CRMConnectorRequest $request): CRMConnector
    {
        return CRMConnector::fromPayload(
            $this->http->object('POST', self::crmConnectorsPath($companySlug), [], $request->serialise()),
        );
    }

    /** Update a campaign CRM sync connector. */
    public function updateCRMConnector(
        string $companySlug,
        string $connectorId,
        CRMConnectorRequest $request,
    ): CRMConnector {
        return CRMConnector::fromPayload(
            $this->http->object('PUT', self::crmConnectorsPath($companySlug) . '/' . rawurlencode($connectorId), [], $request->serialise()),
        );
    }

    /** Permanently revoke a campaign CRM sync connector. */
    public function revokeCRMConnector(string $companySlug, string $connectorId): CRMConnector
    {
        return CRMConnector::fromPayload(
            $this->http->object('POST', self::crmConnectorsPath($companySlug) . '/' . rawurlencode($connectorId) . '/revoke'),
        );
    }

    /** Queue one idempotent contact sync delivery for a CRM connector. */
    public function queueCRMSync(
        string $companySlug,
        string $connectorId,
        CRMSyncRequest $request,
    ): CRMSyncDelivery {
        return CRMSyncDelivery::fromPayload(
            $this->http->object('POST', self::crmConnectorsPath($companySlug) . '/' . rawurlencode($connectorId) . '/sync', [], $request->serialise()),
        );
    }

    /** List CRM sync deliveries for a connector. */
    public function listCRMSyncDeliveries(
        string $companySlug,
        string $connectorId,
        ?int $limit = null,
    ): CRMSyncDeliveryList {
        return CRMSyncDeliveryList::fromPayload(
            $this->http->object('GET', self::crmConnectorsPath($companySlug) . '/' . rawurlencode($connectorId) . '/deliveries', ['limit' => $limit]),
        );
    }

    private static function newslettersPath(string $companySlug): string
    {
        return '/api/v1/campaign-email/newsletters/' . rawurlencode($companySlug);
    }

    private static function journeysPath(string $companySlug): string
    {
        return '/api/v1/campaign-email/journeys/' . rawurlencode($companySlug);
    }

    private static function contactsPath(string $companySlug): string
    {
        return '/api/v1/campaign-email/contacts/' . rawurlencode($companySlug);
    }

    private static function signupFormPath(string $companySlug): string
    {
        return '/api/v1/campaign-email/signup-forms/' . rawurlencode($companySlug);
    }

    private static function audienceListsPath(string $companySlug): string
    {
        return '/api/v1/campaign-email/audience-lists/' . rawurlencode($companySlug);
    }

    private static function addressChecksPath(string $companySlug): string
    {
        return '/api/v1/campaign-email/address-checks/' . rawurlencode($companySlug);
    }

    private static function inboundDomainsPath(string $companySlug): string
    {
        return '/api/v1/campaign-email/inbound-domains/' . rawurlencode($companySlug);
    }

    private static function inboundMessagesPath(string $companySlug): string
    {
        return '/api/v1/campaign-email/inbound-messages/' . rawurlencode($companySlug);
    }

    private static function trackingSettingsPath(string $companySlug): string
    {
        return '/api/v1/campaign-email/tracking-settings/' . rawurlencode($companySlug);
    }

    private static function trackingMetricsPath(string $companySlug): string
    {
        return '/api/v1/campaign-email/tracking-metrics/' . rawurlencode($companySlug);
    }

    private static function archivesPath(string $companySlug): string
    {
        return '/api/v1/campaign-email/archives/' . rawurlencode($companySlug);
    }

    private static function leadScoreRulesPath(string $companySlug): string
    {
        return '/api/v1/campaign-email/lead-scoring/rules/' . rawurlencode($companySlug);
    }

    private static function leadScoresPath(string $companySlug): string
    {
        return '/api/v1/campaign-email/lead-scoring/scores/' . rawurlencode($companySlug);
    }

    private static function crmConnectorsPath(string $companySlug): string
    {
        return '/api/v1/campaign-email/crm-connectors/' . rawurlencode($companySlug);
    }
}

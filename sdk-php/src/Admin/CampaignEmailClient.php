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
use HaakCo\Custd\Admin\CampaignEmail\CampaignNewsletter;
use HaakCo\Custd\Admin\CampaignEmail\CampaignNewsletterList;
use HaakCo\Custd\Admin\CampaignEmail\CampaignNewsletterRequest;
use HaakCo\Custd\Admin\CampaignEmail\CampaignRunScheduleRequest;
use HaakCo\Custd\Admin\CampaignEmail\CampaignRunStatus;
use HaakCo\Custd\Admin\CampaignEmail\Confirmation;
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
}

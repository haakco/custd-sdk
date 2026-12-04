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
use HaakCo\Custd\Admin\CampaignEmail\CampaignContactField;
use HaakCo\Custd\Admin\CampaignEmail\CampaignContactFieldList;
use HaakCo\Custd\Admin\CampaignEmail\CampaignContactProfile;
use HaakCo\Custd\Admin\CampaignEmail\CampaignContactProfileDetail;
use HaakCo\Custd\Admin\CampaignEmail\CampaignContactProfileUpdate;
use HaakCo\Custd\Admin\CampaignEmail\CampaignRunScheduleRequest;
use HaakCo\Custd\Admin\CampaignEmail\CampaignRunStatus;
use HaakCo\Custd\Admin\CampaignEmail\CampaignWelcomeActivation;
use HaakCo\Custd\Admin\CampaignEmail\CampaignWelcomeDefinition;
use HaakCo\Custd\Admin\CampaignEmail\CampaignWelcomeEnrollment;
use HaakCo\Custd\Admin\CampaignEmail\CampaignWelcomePause;
use HaakCo\Custd\Admin\CampaignEmail\CampaignWelcomeSignup;
use HaakCo\Custd\Admin\CampaignEmail\CampaignWelcomeState;
use HaakCo\Custd\Admin\CampaignEmail\Confirmation;
use HaakCo\Custd\Admin\CampaignEmail\Permission;
use HaakCo\Custd\Admin\CampaignEmail\PublishCampaignEmailRevisionRequest;
use HaakCo\Custd\Admin\CampaignEmail\Recipient;
use HaakCo\Custd\Fields;
use HaakCo\Custd\MetadataRecorder;

/**
 * CampaignEmailClient publishes campaign email revisions, schedules and cancels runs, keeps recipient
 * permissions and runs the welcome sequence.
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

    /**
     * Configure a pinned welcome funnel.
     */
    public function configureWelcome(CampaignWelcomeDefinition $request, ?string $companySlug = null): CampaignWelcomeState
    {
        return CampaignWelcomeState::fromPayload($this->http->object('PUT', '/api/v1/admin/campaign-email-welcome/definition', ['companySlug' => $companySlug], $request->serialise()));
    }

    /**
     * Pause or resume welcome funnel submissions.
     */
    public function pauseWelcome(CampaignWelcomePause $request, ?string $companySlug = null): CampaignWelcomeState
    {
        return CampaignWelcomeState::fromPayload($this->http->object('PUT', '/api/v1/admin/campaign-email-welcome/pause', ['companySlug' => $companySlug], $request->serialise()));
    }

    /**
     * Record first-party contact activation and exit the reminder.
     */
    public function recordWelcomeActivation(CampaignWelcomeActivation $request, ?string $companySlug = null): CampaignWelcomeEnrollment
    {
        return CampaignWelcomeEnrollment::fromPayload($this->http->object('POST', '/api/v1/admin/campaign-email-welcome/activation', ['companySlug' => $companySlug], $request->serialise()));
    }

    /**
     * Enter a contact with recorded opt-in evidence.
     */
    public function recordWelcomeSignup(CampaignWelcomeSignup $request, ?string $companySlug = null): CampaignWelcomeEnrollment
    {
        return CampaignWelcomeEnrollment::fromPayload($this->http->object('POST', '/api/v1/admin/campaign-email-welcome/confirmed-signup', ['companySlug' => $companySlug], $request->serialise()));
    }

    /**
     * Inspect a contact's welcome enrollment and delivery runs.
     */
    public function getWelcomeEnrollment(string $contactId, ?string $companySlug = null): CampaignWelcomeEnrollment
    {
        return CampaignWelcomeEnrollment::fromPayload($this->http->object('GET', '/api/v1/admin/campaign-email-welcome/contacts/' . rawurlencode($contactId), ['companySlug' => $companySlug], null));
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

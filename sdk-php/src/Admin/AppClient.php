<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin;

use HaakCo\Custd\Admin\App\AppAuditEventBatch;
use HaakCo\Custd\Admin\App\AppCreateRequest;
use HaakCo\Custd\Admin\App\AppCreation;
use HaakCo\Custd\Admin\App\AppDeployCredentialList;
use HaakCo\Custd\Admin\App\AppListResponse;
use HaakCo\Custd\Admin\App\AppNativeSignInRequest;
use HaakCo\Custd\Admin\App\AppOverview;
use HaakCo\Custd\Admin\App\AppPrincipalAuthorityDecision;
use HaakCo\Custd\Admin\App\AppPrincipalAuthorityRequest;
use HaakCo\Custd\Admin\App\AppProcessingConfig;
use HaakCo\Custd\Admin\App\AppProcessingConfigUpdateRequest;
use HaakCo\Custd\Admin\App\AppProcessingCreateJobRequest;
use HaakCo\Custd\Admin\App\AppProcessingJob;
use HaakCo\Custd\Admin\App\AppProcessingJobList;
use HaakCo\Custd\Admin\App\AppProcessingMergeCandidatesRequest;
use HaakCo\Custd\Admin\App\AppProcessingStatus;
use HaakCo\Custd\Admin\App\AppProcessingUsage;
use HaakCo\Custd\Admin\App\AppRealtimeGrant;
use HaakCo\Custd\Admin\App\AppRealtimeGrantRequest;
use HaakCo\Custd\Admin\App\AppRealtimePublishBatch;
use HaakCo\Custd\Admin\App\AppRealtimePublishResult;
use HaakCo\Custd\Admin\App\AppRealtimeStatus;
use HaakCo\Custd\Admin\App\AppServerCredential;
use HaakCo\Custd\Admin\App\AppServerCredentialList;
use HaakCo\Custd\Admin\App\AppServerCredentialScopeAudit;
use HaakCo\Custd\Admin\App\AppSignInRequest;
use HaakCo\Custd\Admin\App\AppSummary;
use HaakCo\Custd\Admin\App\AppUsageBatch;
use HaakCo\Custd\Admin\App\AppWriteResult;
use HaakCo\Custd\Admin\App\CreateEnvironmentServerCredentialRequest;
use HaakCo\Custd\Admin\App\DeployCredential;
use HaakCo\Custd\Admin\App\EnvironmentServerCredential;
use HaakCo\Custd\Admin\App\EnvironmentServerCredentialList;
use HaakCo\Custd\Admin\App\EnvironmentServerCredentialSummary;
use HaakCo\Custd\Admin\App\HostedAppRemoval;
use HaakCo\Custd\Admin\App\UpdateEnvironmentServerCredentialRequest;

/**
 * AppClient creates and operates the tenant's hosted applications: their sign-in, deploy and server credentials and
 * pause state. An app's own server also uses it, with an app server credential, to record its audit events and usage.
 */
final class AppClient
{
    private readonly ApiHttp $http;

    /** @param string|callable():string $token Bearer token, or a provider run per request. */
    public function __construct(string $baseUrl, string|callable $token, ?callable $transport = null)
    {
        $this->http = new ApiHttp($baseUrl, $token, $transport);
    }

    /**
     * List apps with one status each.
     */
    public function list(?string $after = null): AppListResponse
    {
        return AppListResponse::fromPayload($this->http->object('GET', '/api/v1/admin/apps', ['after' => $after], null));
    }

    /**
     * Read one app.
     */
    public function get(string $slug): AppOverview
    {
        return AppOverview::fromPayload($this->http->object('GET', '/api/v1/admin/apps/' . rawurlencode($slug), [], null));
    }

    /**
     * Create an app from its name.
     */
    public function create(AppCreateRequest $request, string $idempotencyKey): AppCreation
    {
        return AppCreation::fromPayload($this->http->object('POST', '/api/v1/admin/apps', [], $request->serialise(), $idempotencyKey));
    }

    /**
     * List an app's CI deploy credentials.
     */
    public function listDeployCredentials(string $slug): AppDeployCredentialList
    {
        return AppDeployCredentialList::fromPayload($this->http->object('GET', '/api/v1/admin/apps/' . rawurlencode($slug) . '/deploy-credentials', [], null));
    }

    /**
     * Create a CI deploy credential for an app.
     */
    public function createDeployCredential(string $slug): DeployCredential
    {
        return DeployCredential::fromPayload($this->http->object('POST', '/api/v1/admin/apps/' . rawurlencode($slug) . '/deploy-credentials', [], null));
    }

    /**
     * Delete an app's CI deploy credential.
     */
    public function deleteDeployCredential(string $slug, string $clientId): void
    {
        $this->http->none('DELETE', '/api/v1/admin/apps/' . rawurlencode($slug) . '/deploy-credentials/' . rawurlencode($clientId), [], null);
    }

    /**
     * List an app's purchase handoff credentials.
     */
    public function listPurchaseHandoffCredentials(string $slug): AppDeployCredentialList
    {
        return AppDeployCredentialList::fromPayload($this->http->object('GET', '/api/v1/admin/apps/' . rawurlencode($slug) . '/purchase-handoff-credentials', [], null));
    }

    /**
     * Create a purchase handoff credential for an app.
     */
    public function createPurchaseHandoffCredential(string $slug): DeployCredential
    {
        return DeployCredential::fromPayload($this->http->object('POST', '/api/v1/admin/apps/' . rawurlencode($slug) . '/purchase-handoff-credentials', [], null));
    }

    /**
     * Delete an app's purchase handoff credential.
     */
    public function deletePurchaseHandoffCredential(string $slug, string $clientId): void
    {
        $this->http->none('DELETE', '/api/v1/admin/apps/' . rawurlencode($slug) . '/purchase-handoff-credentials/' . rawurlencode($clientId), [], null);
    }

    /**
     * List an app's server credentials.
     */
    public function listServerCredentials(string $slug): AppServerCredentialList
    {
        return AppServerCredentialList::fromPayload($this->http->object('GET', '/api/v1/admin/apps/' . rawurlencode($slug) . '/server-credentials', [], null));
    }

    /**
     * Create a server credential for an app, reaching only the Custd services the request selects. Its secret is in
     * this response only.
     */
    public function createServerCredential(string $slug, CreateEnvironmentServerCredentialRequest $request): AppServerCredential
    {
        return AppServerCredential::fromPayload($this->http->object('POST', '/api/v1/admin/apps/' . rawurlencode($slug) . '/server-credentials', [], $request->serialise()));
    }

    /**
     * Replace the selected services and scopes on an app's server credential, keeping its secret.
     */
    public function updateServerCredential(
        string $slug,
        string $clientId,
        UpdateEnvironmentServerCredentialRequest $request,
    ): EnvironmentServerCredentialSummary {
        return EnvironmentServerCredentialSummary::fromPayload(
            $this->http->object(
                'PATCH',
                '/api/v1/admin/apps/' . rawurlencode($slug) . '/server-credentials/' . rawurlencode($clientId),
                [],
                $request->serialise(),
            ),
        );
    }

    /**
     * Find live app server credentials of every company whose scopes are empty or unreadable. Needs platform authority.
     */
    public function auditServerCredentialScopes(): AppServerCredentialScopeAudit
    {
        return AppServerCredentialScopeAudit::fromPayload($this->http->object('GET', '/api/v1/admin/platform/app-server-credentials/scope-audit'));
    }

    /**
     * Atomically replace an app's server credential secret, keeping its services and scopes. The new secret is in this response only.
     */
    public function replaceServerCredential(string $slug, string $clientId): EnvironmentServerCredential
    {
        return EnvironmentServerCredential::fromPayload(
            $this->http->object(
                'POST',
                '/api/v1/admin/apps/' . rawurlencode($slug) . '/server-credentials/' . rawurlencode($clientId) . '/replace',
                [],
                null,
            ),
        );
    }

    /**
     * Delete an app's server credential. Repeating a delete that failed part-way finishes it.
     */
    public function deleteServerCredential(string $slug, string $clientId): void
    {
        $this->http->none('DELETE', '/api/v1/admin/apps/' . rawurlencode($slug) . '/server-credentials/' . rawurlencode($clientId), [], null);
    }

    /**
     * List active server credentials bound to a project environment (with or without a hosted app).
     */
    public function listEnvironmentServerCredentials(string $environmentId): EnvironmentServerCredentialList
    {
        return EnvironmentServerCredentialList::fromPayload(
            $this->http->object('GET', '/api/v1/admin/environments/' . rawurlencode($environmentId) . '/server-credentials'),
        );
    }

    /**
     * Create an environment-scoped server credential carrying only the chosen Custd services.
     */
    public function createEnvironmentServerCredential(
        string $environmentId,
        CreateEnvironmentServerCredentialRequest $request,
    ): EnvironmentServerCredential {
        return EnvironmentServerCredential::fromPayload(
            $this->http->object(
                'POST',
                '/api/v1/admin/environments/' . rawurlencode($environmentId) . '/server-credentials',
                [],
                $request->serialise(),
            ),
        );
    }

    /**
     * Replace the selected services and scopes on an environment server credential.
     */
    public function updateEnvironmentServerCredential(
        string $environmentId,
        string $clientId,
        UpdateEnvironmentServerCredentialRequest $request,
    ): EnvironmentServerCredentialSummary {
        return EnvironmentServerCredentialSummary::fromPayload(
            $this->http->object(
                'PATCH',
                '/api/v1/admin/environments/' . rawurlencode($environmentId) . '/server-credentials/' . rawurlencode($clientId),
                [],
                $request->serialise(),
            ),
        );
    }

    /**
     * Atomically replace an environment server credential secret, keeping its services and scopes. The new secret is in this response only.
     */
    public function replaceEnvironmentServerCredential(string $environmentId, string $clientId): EnvironmentServerCredential
    {
        return EnvironmentServerCredential::fromPayload(
            $this->http->object(
                'POST',
                '/api/v1/admin/environments/' . rawurlencode($environmentId) . '/server-credentials/' . rawurlencode($clientId) . '/replace',
                [],
                null,
            ),
        );
    }

    /**
     * Delete an environment server credential and its OAuth client.
     */
    public function deleteEnvironmentServerCredential(string $environmentId, string $clientId): void
    {
        $this->http->none(
            'DELETE',
            '/api/v1/admin/environments/' . rawurlencode($environmentId) . '/server-credentials/' . rawurlencode($clientId),
        );
    }

    /**
     * Record the app's audit events. Call it with the app's server credential.
     */
    public function recordAuditEvents(string $slug, AppAuditEventBatch $batch): AppWriteResult
    {
        return AppWriteResult::fromPayload($this->http->object('POST', '/api/v1/admin/apps/' . rawurlencode($slug) . '/audit-events', [], $batch->serialise()));
    }

    /**
     * Record the app's usage facts. Call it with the app's server credential.
     */
    public function recordUsage(string $slug, AppUsageBatch $batch): AppWriteResult
    {
        return AppWriteResult::fromPayload($this->http->object('POST', '/api/v1/admin/apps/' . rawurlencode($slug) . '/usage', [], $batch->serialise()));
    }

    /**
     * Ask whether a principal is still an enabled member of the organisation with access to the app. Call it with the
     * app's server credential. An exception means Custd could not answer, never a refusal.
     */
    public function checkPrincipalAuthority(string $slug, AppPrincipalAuthorityRequest $request): AppPrincipalAuthorityDecision
    {
        return AppPrincipalAuthorityDecision::fromPayload($this->http->object('POST', '/api/v1/admin/apps/' . rawurlencode($slug) . '/principal-authority', [], $request->serialise()));
    }

    /**
     * Publish channel revision changes for the app. Call it with the app's server credential holding
     * apps.realtime.publish.
     */
    public function publishRealtimeChanges(string $slug, AppRealtimePublishBatch $batch): AppRealtimePublishResult
    {
        return AppRealtimePublishResult::fromPayload($this->http->object('POST', '/api/v1/app-realtime/' . rawurlencode($slug) . '/changes', [], $batch->serialise()));
    }

    /**
     * Mint a short-lived listen-only grant for up to 16 channels. Call it with the app's server credential holding
     * apps.realtime.publish and hand the grant to the client.
     */
    public function createRealtimeGrant(string $slug, AppRealtimeGrantRequest $request): AppRealtimeGrant
    {
        return AppRealtimeGrant::fromPayload($this->http->object('POST', '/api/v1/app-realtime/' . rawurlencode($slug) . '/grants', [], $request->serialise()));
    }

    /**
     * Read visible realtime live-update state for the app. Callable with an app server credential holding
     * apps.realtime.publish or by a signed-in member allowed to read the app.
     */
    public function getRealtimeStatus(string $slug): AppRealtimeStatus
    {
        return AppRealtimeStatus::fromPayload($this->http->object('GET', '/api/v1/app-realtime/' . rawurlencode($slug) . '/status', [], null));
    }

    public function createProcessingJob(string $slug, AppProcessingCreateJobRequest $request): AppProcessingJob
    {
        return AppProcessingJob::fromPayload($this->http->object('POST', '/api/v1/app-processing/' . rawurlencode($slug) . '/jobs', [], $request->serialise()));
    }

    public function listProcessingJobs(
        string $slug,
        string $organisationId,
        ?int $limit = null,
        ?int $offset = null,
    ): AppProcessingJobList {
        return AppProcessingJobList::fromPayload($this->http->object(
            'GET',
            '/api/v1/app-processing/' . rawurlencode($slug) . '/jobs',
            ['organisationId' => $organisationId, 'limit' => $limit, 'offset' => $offset],
            null,
        ));
    }

    public function getProcessingJob(string $slug, string $jobId, string $organisationId): AppProcessingJob
    {
        return AppProcessingJob::fromPayload($this->http->object('GET', '/api/v1/app-processing/' . rawurlencode($slug) . '/jobs/' . rawurlencode($jobId), ['organisationId' => $organisationId], null));
    }

    public function getProcessingStatus(string $slug): AppProcessingStatus
    {
        return AppProcessingStatus::fromPayload($this->http->object('GET', '/api/v1/app-processing/' . rawurlencode($slug) . '/status', [], null));
    }

    public function mergeProcessingCandidates(string $slug, AppProcessingMergeCandidatesRequest $request): AppProcessingJob
    {
        return AppProcessingJob::fromPayload($this->http->object('POST', '/api/v1/app-processing/' . rawurlencode($slug) . '/candidates/merge', [], $request->serialise()));
    }

    /** Get effective app processing configuration and current month spend. */
    public function getAppProcessingConfig(string $slug): AppProcessingConfig
    {
        return AppProcessingConfig::fromPayload($this->http->object('GET', '/api/v1/app-processing/' . rawurlencode($slug) . '/config', [], null));
    }

    /** Update app processing configuration. */
    public function updateAppProcessingConfig(string $slug, AppProcessingConfigUpdateRequest $request): AppProcessingConfig
    {
        return AppProcessingConfig::fromPayload($this->http->object('PUT', '/api/v1/app-processing/' . rawurlencode($slug) . '/config', [], $request->serialise()));
    }

    /** Get monthly app processing usage and fallback/vision job counts. */
    public function getAppProcessingUsage(string $slug, ?string $month = null, ?string $organisationId = null): AppProcessingUsage
    {
        return AppProcessingUsage::fromPayload($this->http->object(
            'GET',
            '/api/v1/app-processing/' . rawurlencode($slug) . '/usage',
            ['month' => $month, 'organisationId' => $organisationId],
            null,
        ));
    }

    /**
     * Pause an app.
     */
    public function pause(string $slug, string $idempotencyKey): AppSummary
    {
        return AppSummary::fromPayload($this->http->object('POST', '/api/v1/admin/apps/' . rawurlencode($slug) . '/pause', [], null, $idempotencyKey));
    }

    /**
     * Repair an app's setup.
     */
    public function repair(string $slug, string $idempotencyKey): AppSummary
    {
        return AppSummary::fromPayload($this->http->object('POST', '/api/v1/admin/apps/' . rawurlencode($slug) . '/repair', [], null, $idempotencyKey));
    }

    /**
     * Resume an app.
     */
    public function resume(string $slug, string $idempotencyKey): AppSummary
    {
        return AppSummary::fromPayload($this->http->object('POST', '/api/v1/admin/apps/' . rawurlencode($slug) . '/resume', [], null, $idempotencyKey));
    }

    /**
     * Set an app's sign-in mode.
     */
    public function setSignIn(string $slug, AppSignInRequest $request, string $idempotencyKey): AppSummary
    {
        return AppSummary::fromPayload($this->http->object('POST', '/api/v1/admin/apps/' . rawurlencode($slug) . '/sign-in', [], $request->serialise(), $idempotencyKey));
    }

    /**
     * Declare or remove an app's native sign-in client for desktop and CLI clients.
     */
    public function setNativeSignIn(string $slug, AppNativeSignInRequest $request, string $idempotencyKey): AppSummary
    {
        return AppSummary::fromPayload($this->http->object('POST', '/api/v1/admin/apps/' . rawurlencode($slug) . '/native-sign-in', [], $request->serialise(), $idempotencyKey));
    }

    /**
     * Stop hosting an app and delete its releases, items and hosted Site. Its environment, logins, files, project
     * secrets and server credentials stay.
     */
    public function removeHostedAppOnly(string $slug): HostedAppRemoval
    {
        return HostedAppRemoval::fromPayload($this->http->object('DELETE', '/api/v1/admin/apps/' . rawurlencode($slug) . '/hosting'));
    }
}

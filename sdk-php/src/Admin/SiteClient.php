<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin;

use HaakCo\Custd\Admin\Site\AppEnvironmentAlertDestination;
use HaakCo\Custd\Admin\Site\AppErrorMessageCaptureResponse;
use HaakCo\Custd\Admin\Site\AppLinkSuggestionsResponse;
use HaakCo\Custd\Admin\Site\ErrorMessageCaptureRequest;
use HaakCo\Custd\Admin\Site\MobileErrorIntakeRequest;
use HaakCo\Custd\Admin\Site\MobileErrorIntakeResponse;
use HaakCo\Custd\Admin\Site\MobileErrorKey;
use HaakCo\Custd\Admin\Site\MobileErrorKeyCreateRequest;
use HaakCo\Custd\Admin\Site\MobileErrorKeyCreateResponse;
use HaakCo\Custd\Admin\Site\MobileErrorKeyEnabledRequest;
use HaakCo\Custd\Admin\Site\MobileErrorKeyListResponse;
use HaakCo\Custd\Admin\Site\MobileErrorKeyRotateRequest;
use HaakCo\Custd\Admin\Site\MobileErrorKeyRotateResponse;
use HaakCo\Custd\Admin\Site\ServerErrorSite;
use HaakCo\Custd\Admin\Site\ServerErrorSiteEnabledRequest;
use HaakCo\Custd\Admin\Site\ServerErrorSiteKeyResponse;
use HaakCo\Custd\Admin\Site\Site;
use HaakCo\Custd\Admin\Site\SiteAppEnvironmentLinkRequest;
use HaakCo\Custd\Admin\Site\SiteCreateRequest;
use HaakCo\Custd\Admin\Site\SiteCreateResponse;
use HaakCo\Custd\Admin\Site\SiteListResponse;
use HaakCo\Custd\Admin\Site\SiteUpdateRequest;
use HaakCo\Custd\Admin\Site\SiteWriteKeyResponse;
use HaakCo\Custd\Admin\SiteDomain\SiteAlertDestinationRequest;

/**
 * SiteClient creates, lists, changes and deletes the tenant's Sites and rotates their write keys.
 */
final class SiteClient
{
    private readonly ApiHttp $http;

    /** @param string|callable():string $token Bearer token, or a provider run per request. */
    public function __construct(string $baseUrl, string|callable $token, ?callable $transport = null)
    {
        $this->http = new ApiHttp($baseUrl, $token, $transport);
    }

    /**
     * Update site config.
     */
    public function update(string $siteUuid, SiteUpdateRequest $request): Site
    {
        return Site::fromPayload($this->http->object('PATCH', '/api/v1/admin/sites/' . rawurlencode($siteUuid), [], $request->serialise()));
    }

    /**
     * Create a site.
     */
    public function create(SiteCreateRequest $request): SiteCreateResponse
    {
        return SiteCreateResponse::fromPayload($this->http->object('POST', '/api/v1/admin/sites', [], $request->serialise()));
    }

    /**
     * List sites.
     */
    public function list(): SiteListResponse
    {
        return SiteListResponse::fromPayload($this->http->object('GET', '/api/v1/admin/sites', [], null));
    }

    /**
     * Get a site.
     */
    public function get(string $siteUuid): Site
    {
        return Site::fromPayload($this->http->object('GET', '/api/v1/admin/sites/' . rawurlencode($siteUuid), [], null));
    }

    /**
     * Delete a site.
     */
    public function delete(string $siteUuid): void
    {
        $this->http->none('DELETE', '/api/v1/admin/sites/' . rawurlencode($siteUuid), [], null);
    }

    /**
     * Rotate site write key.
     */
    public function rotateWriteKey(string $siteUuid): SiteWriteKeyResponse
    {
        return SiteWriteKeyResponse::fromPayload($this->http->object('POST', '/api/v1/admin/sites/' . rawurlencode($siteUuid) . '/rotate-write-key', [], null));
    }

    /**
     * Link or unlink a Site with an application environment.
     */
    public function setAppEnvironment(string $siteUuid, SiteAppEnvironmentLinkRequest $request, ?string $companySlug = null): Site
    {
        return Site::fromPayload($this->http->object('PUT', '/api/v1/sites/' . rawurlencode($siteUuid) . '/app-environment', ['companySlug' => $companySlug], $request->serialise()));
    }

    /**
     * List suggested application environment links for unlinked Sites.
     */
    public function listAppLinkSuggestions(?string $companySlug = null): AppLinkSuggestionsResponse
    {
        return AppLinkSuggestionsResponse::fromPayload($this->http->object('GET', '/api/v1/sites/app-link-suggestions', ['companySlug' => $companySlug], null));
    }

    /**
     * Enable or disable error message capture for one Site.
     */
    public function setErrorMessageCapture(string $siteUuid, ErrorMessageCaptureRequest $request, ?string $companySlug = null): Site
    {
        return Site::fromPayload($this->http->object('PUT', '/api/v1/sites/' . rawurlencode($siteUuid) . '/error-message-capture', ['companySlug' => $companySlug], $request->serialise()));
    }

    /**
     * Ensure a managed server error Site exists for an application environment.
     */
    public function ensureEnvironmentServerErrorSite(string $environmentId, ?string $companySlug = null): ServerErrorSite
    {
        return ServerErrorSite::fromPayload($this->http->object('POST', '/api/v1/admin/environments/' . rawurlencode($environmentId) . '/server-error-site', ['companySlug' => $companySlug], null));
    }

    /**
     * Rotate the write key of an environment's managed server error Site.
     */
    public function rotateEnvironmentServerErrorSiteKey(string $environmentId, ?string $companySlug = null): ServerErrorSiteKeyResponse
    {
        return ServerErrorSiteKeyResponse::fromPayload($this->http->object('POST', '/api/v1/admin/environments/' . rawurlencode($environmentId) . '/server-error-site/rotate-key', ['companySlug' => $companySlug], null));
    }

    /**
     * Enable or disable an environment's managed server error Site.
     */
    public function setEnvironmentServerErrorSiteEnabled(string $environmentId, ServerErrorSiteEnabledRequest $request, ?string $companySlug = null): Site
    {
        return Site::fromPayload($this->http->object('PUT', '/api/v1/admin/environments/' . rawurlencode($environmentId) . '/server-error-site/enabled', ['companySlug' => $companySlug], $request->serialise()));
    }

    /**
     * Read the alert recipients configured for an application environment.
     */
    public function getEnvironmentAlertRecipients(string $environmentId, ?string $companySlug = null): AppEnvironmentAlertDestination
    {
        return AppEnvironmentAlertDestination::fromPayload($this->http->object('GET', '/api/v1/admin/environments/' . rawurlencode($environmentId) . '/alert-recipients', ['companySlug' => $companySlug], null));
    }

    /**
     * Replace the alert recipients configured for an application environment.
     */
    public function setEnvironmentAlertRecipients(string $environmentId, SiteAlertDestinationRequest $request, ?string $companySlug = null): AppEnvironmentAlertDestination
    {
        return AppEnvironmentAlertDestination::fromPayload($this->http->object('PUT', '/api/v1/admin/environments/' . rawurlencode($environmentId) . '/alert-recipients', ['companySlug' => $companySlug], $request->serialise()));
    }

    /**
     * Enable or disable error message capture across every Site in an application environment.
     */
    public function setEnvironmentErrorMessageCapture(string $environmentId, ErrorMessageCaptureRequest $request, ?string $companySlug = null): AppErrorMessageCaptureResponse
    {
        return AppErrorMessageCaptureResponse::fromPayload($this->http->object('PUT', '/api/v1/admin/environments/' . rawurlencode($environmentId) . '/error-message-capture', ['companySlug' => $companySlug], $request->serialise()));
    }

    /**
     * List a Site's mobile error intake switch and all mobile error key metadata.
     */
    public function listMobileErrorKeys(string $siteUuid, ?string $companySlug = null): MobileErrorKeyListResponse
    {
        return MobileErrorKeyListResponse::fromPayload(
            $this->http->object('GET', '/api/v1/sites/' . rawurlencode($siteUuid) . '/mobile-error-keys', ['companySlug' => $companySlug], null),
        );
    }

    /**
     * Create a write-only public mobile error key (`site_mk_*`) for a Site. The plaintext key is returned once.
     */
    public function createMobileErrorKey(string $siteUuid, MobileErrorKeyCreateRequest $request, ?string $companySlug = null): MobileErrorKeyCreateResponse
    {
        return MobileErrorKeyCreateResponse::fromPayload(
            $this->http->object('POST', '/api/v1/sites/' . rawurlencode($siteUuid) . '/mobile-error-keys', ['companySlug' => $companySlug], $request->serialise()),
        );
    }

    /**
     * Rotate a mobile error key with an optional overlap period (0..168 hours; server defaults to 24).
     */
    public function rotateMobileErrorKey(
        string $siteUuid,
        string $keyUuid,
        ?MobileErrorKeyRotateRequest $request = null,
        ?string $companySlug = null,
    ): MobileErrorKeyRotateResponse {
        $payload = ($request ?? new MobileErrorKeyRotateRequest())->serialise();

        return MobileErrorKeyRotateResponse::fromPayload(
            $this->http->object(
                'POST',
                '/api/v1/sites/' . rawurlencode($siteUuid) . '/mobile-error-keys/' . rawurlencode($keyUuid) . '/rotate',
                ['companySlug' => $companySlug],
                $payload,
            ),
        );
    }

    /**
     * Enable or disable a single mobile error key.
     */
    public function setMobileErrorKeyEnabled(
        string $siteUuid,
        string $keyUuid,
        MobileErrorKeyEnabledRequest $request,
        ?string $companySlug = null,
    ): MobileErrorKey {
        return MobileErrorKey::fromPayload(
            $this->http->object(
                'PUT',
                '/api/v1/sites/' . rawurlencode($siteUuid) . '/mobile-error-keys/' . rawurlencode($keyUuid) . '/enabled',
                ['companySlug' => $companySlug],
                $request->serialise(),
            ),
        );
    }

    /**
     * Immediately revoke a mobile error key.
     */
    public function revokeMobileErrorKey(string $siteUuid, string $keyUuid, ?string $companySlug = null): void
    {
        $this->http->none(
            'DELETE',
            '/api/v1/sites/' . rawurlencode($siteUuid) . '/mobile-error-keys/' . rawurlencode($keyUuid),
            ['companySlug' => $companySlug],
            null,
        );
    }

    /**
     * Enable or disable mobile error intake for an entire Site.
     */
    public function setMobileErrorIntakeEnabled(
        string $siteUuid,
        MobileErrorIntakeRequest $request,
        ?string $companySlug = null,
    ): MobileErrorIntakeResponse {
        return MobileErrorIntakeResponse::fromPayload(
            $this->http->object(
                'PUT',
                '/api/v1/sites/' . rawurlencode($siteUuid) . '/mobile-error-intake',
                ['companySlug' => $companySlug],
                $request->serialise(),
            ),
        );
    }
}

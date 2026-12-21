<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin;

use HaakCo\Custd\Admin\Site\AppEnvironmentAlertDestination;
use HaakCo\Custd\Admin\Site\AppErrorMessageCaptureResponse;
use HaakCo\Custd\Admin\Site\AppLinkSuggestionsResponse;
use HaakCo\Custd\Admin\Site\ErrorMessageCaptureRequest;
use HaakCo\Custd\Admin\Site\ServerErrorSite;
use HaakCo\Custd\Admin\Site\ServerErrorSiteEnabledRequest;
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
    public function rotateEnvironmentServerErrorSiteKey(string $environmentId, ?string $companySlug = null): SiteWriteKeyResponse
    {
        return SiteWriteKeyResponse::fromPayload($this->http->object('POST', '/api/v1/admin/environments/' . rawurlencode($environmentId) . '/server-error-site/rotate-key', ['companySlug' => $companySlug], null));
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
}

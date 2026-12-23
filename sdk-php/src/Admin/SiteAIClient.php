<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin;

use HaakCo\Custd\Admin\SiteDomain\SiteAIConsentRequest;
use HaakCo\Custd\Admin\SiteDomain\SiteAIKeyRequest;
use HaakCo\Custd\Admin\SiteDomain\SiteAIOwnerHandoff;
use HaakCo\Custd\Admin\SiteDomain\SiteAIOwnerHandoffRequest;
use HaakCo\Custd\Admin\SiteDomain\SiteAISettings;
use HaakCo\Custd\Admin\SiteDomain\SiteAISettingsRequest;
use HaakCo\Custd\Admin\SiteDomain\SiteAITenantUsage;
use HaakCo\Custd\Path;

/** Site Insights AI policy, consent and metered usage. */
final class SiteAIClient
{
    use SiteAIClientOperations;

    private const SETTINGS = '/api/v1/site-domains/ai-settings';

    public function __construct(private readonly ApiHttp $http)
    {
    }

    public function getSettings(?string $companySlug = null): SiteAISettings
    {
        return SiteAISettings::fromPayload($this->http->object('GET', self::SETTINGS, ['companySlug' => $companySlug]));
    }

    public function setSettings(SiteAISettingsRequest $request, ?string $companySlug = null): SiteAISettings
    {
        return SiteAISettings::fromPayload($this->http->object('PUT', self::SETTINGS, ['companySlug' => $companySlug], $request->serialise()));
    }

    /** Add one own provider key. The key is write-only. */
    public function addKey(SiteAIKeyRequest $request): SiteAISettings
    {
        return SiteAISettings::fromPayload($this->http->object('POST', self::SETTINGS . '/keys', [], $request->serialise()));
    }

    /** Delete one own provider key. */
    public function removeKey(string $keyUuid): SiteAISettings
    {
        return SiteAISettings::fromPayload($this->http->object('DELETE', self::SETTINGS . '/keys/' . Path::segment($keyUuid)));
    }

    /** Ask Custd to check an unchecked or refused key again. */
    public function checkKey(string $keyUuid): SiteAISettings
    {
        return SiteAISettings::fromPayload($this->http->object('POST', self::SETTINGS . '/keys/' . Path::segment($keyUuid) . '/check'));
    }

    public function setConsent(SiteAIConsentRequest $request): SiteAISettings
    {
        return SiteAISettings::fromPayload($this->http->object('PUT', self::SETTINGS . '/consent', [], $request->serialise()));
    }

    /** Read the tenant's current UTC month. */
    public function getTenantUsage(?string $companySlug = null): SiteAITenantUsage
    {
        return SiteAITenantUsage::fromPayload($this->http->object('GET', '/api/v1/site-domains/ai-usage', ['companySlug' => $companySlug]));
    }

    /**
     * Issue a one-time AI settings handoff for one owner of a data space this broker manages. The tenant is in
     * the request, so no acting company is sent. Redeem it with {@see \HaakCo\Custd\App\PublicReadClient::redeemSiteAIOwnerHandoff()}.
     */
    public function createOwnerHandoff(SiteAIOwnerHandoffRequest $request): SiteAIOwnerHandoff
    {
        return SiteAIOwnerHandoff::fromPayload(
            $this->http->object('POST', '/api/v1/site-domains/ai-owner-handoffs', [], $request->serialise()),
        );
    }
}

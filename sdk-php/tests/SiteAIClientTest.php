<?php

declare(strict_types=1);

namespace HaakCo\Custd\Tests;

use HaakCo\Custd\Admin\SiteDomain\SiteAIConsentRequest;
use HaakCo\Custd\Admin\SiteDomain\SiteAIKeyAttention;
use HaakCo\Custd\Admin\SiteDomain\SiteAIKeyRefusal;
use HaakCo\Custd\Admin\SiteDomain\SiteAIKeyRequest;
use HaakCo\Custd\Admin\SiteDomain\SiteAIKeyStatus;
use HaakCo\Custd\Admin\SiteDomain\SiteAIMode;
use HaakCo\Custd\Admin\SiteDomain\SiteAIProduct;
use HaakCo\Custd\Admin\SiteDomain\SiteAIProvider;
use HaakCo\Custd\Admin\SiteDomain\SiteAISettingsRequest;
use HaakCo\Custd\Admin\SiteDomain\SiteAIUsagePeriod;
use PHPUnit\Framework\TestCase;

final class SiteAIClientTest extends TestCase
{
    use SiteFixtureReplay;

    private static function fixtureFile(): string
    {
        return 'site-ai.json';
    }

    public function testSettingsAndExplicitConsentUseTheTenantRoutes(): void
    {
        $ai = $this->replay($calls, 'settings')->ai();
        $settings = $ai->getSettings();
        self::assertSame(SiteAIMode::OWN_KEY, $settings->aiMode);
        self::assertSame(SiteAIProvider::OPENAI, $settings->aiProvider);
        self::assertSame(SiteAIKeyAttention::KEY_EXPIRING, $settings->keyAttention);
        self::assertCount(2, $settings->keys);
        self::assertSame(SiteAIKeyStatus::IN_USE, $settings->keys[0]->status);
        self::assertSame('2027-01-01T00:00:00Z', $settings->keys[0]->activeUntil);
        self::assertSame(SiteAIKeyStatus::REFUSED, $settings->keys[1]->status);
        self::assertNotNull($settings->keys[1]->refusedAt);
        self::assertSame(SiteAIKeyRefusal::NO_CREDIT, $settings->keys[1]->refusalReason);
        self::assertTrue($settings->ownKeyAvailable);
        self::assertSame('terms-v1', $settings->acceptedTermsVersion);
        self::assertStringNotContainsString('apiKey', json_encode($settings, JSON_THROW_ON_ERROR));

        $key = $settings->keys[1]->uuid;
        $ai->setSettings(new SiteAISettingsRequest(SiteAIMode::OWN_KEY, 10_000_000, SiteAIProvider::OPENAI));
        $ai->addKey(new SiteAIKeyRequest(SiteAIProvider::OPENAI, 'test-only-key', activeUntil: '2027-01-01T00:00:00Z'));
        $ai->checkKey($key);
        $ai->removeKey($key);
        $ai->setConsent(SiteAIConsentRequest::grant('terms-v1'));
        $base = 'http://localhost:8080/api/v1/site-domains/ai-settings';
        self::assertSame([
            'GET ' . $base,
            'PUT ' . $base,
            'POST ' . $base . '/keys',
            'POST ' . $base . '/keys/' . $key . '/check',
            'DELETE ' . $base . '/keys/' . $key,
            'PUT ' . $base . '/consent',
        ], array_column($calls, 'route'));
        self::assertSame([
            null,
            ['aiMode' => 'own-key', 'monthlyCapUsdMicros' => 10_000_000, 'aiProvider' => 'openai'],
            ['provider' => 'openai', 'apiKey' => 'test-only-key', 'activeUntil' => '2027-01-01T00:00:00Z'],
            null,
            null,
            ['action' => 'grant', 'termsVersion' => 'terms-v1'],
        ], array_column($calls, 'body'));

        $revoked = $this->replay($revocation, 'revoked')->ai()->setConsent(SiteAIConsentRequest::revoke());
        self::assertSame([], $revoked->keys);
        self::assertFalse($revoked->ownKeyAvailable);
        self::assertSame([['action' => 'revoke']], array_column($revocation, 'body'));
    }

    public function testUsageKeepsSeparateCostsAndOptionalProductAttribution(): void
    {
        $tenant = $this->replay($tenantCalls, 'tenantUsage')->ai()->getTenantUsage();
        self::assertSame(61, $tenant->monthlyCapUsedUsdMicros);
        self::assertSame(SiteAIUsagePeriod::MONTH, $tenant->usage->period);
        self::assertNull($tenant->usage->rows[0]->samplingProduct);
        self::assertSame(['GET http://localhost:8080/api/v1/site-domains/ai-usage'], array_column($tenantCalls, 'route'));

        $ai = $this->replay($calls, 'platformUsage')->ai();
        $platform = $ai->getPlatformUsage(SiteAIUsagePeriod::PREVIOUS_MONTH);
        $ai->getPlatformUsage();
        $row = $platform->usage->rows[0];
        self::assertSame(SiteAIUsagePeriod::PREVIOUS_MONTH, $platform->usage->period);
        self::assertSame(10_000_000, $platform->samplingMonthlyCapUsdMicros);
        self::assertSame(SiteAIProduct::HOSTING, $row->samplingProduct);
        self::assertSame([13, 27, 61], [$row->confirmedCostUsdMicros, $row->estimatedCostUsdMicros, $row->capAccountedUsdMicros]);
        self::assertSame([
            'GET http://localhost:8080/api/v1/admin/site-insights/ai-usage?period=previous-month',
            'GET http://localhost:8080/api/v1/admin/site-insights/ai-usage',
        ], array_column($calls, 'route'));
    }

    public function testSettingsAndUsageForwardCompanySlugWhenGiven(): void
    {
        $settings = $this->replay($calls, 'settings')->ai();
        $settings->getSettings('hc-space-1');
        $settings->setSettings(new SiteAISettingsRequest(SiteAIMode::OWN_KEY, 10_000_000, SiteAIProvider::OPENAI), 'hc-space-1');

        $this->replay($usageCalls, 'tenantUsage')->ai()->getTenantUsage('hc-space-1');

        self::assertSame([
            'GET http://localhost:8080/api/v1/site-domains/ai-settings?companySlug=hc-space-1',
            'PUT http://localhost:8080/api/v1/site-domains/ai-settings?companySlug=hc-space-1',
        ], array_column($calls, 'route'));
        self::assertSame([
            'GET http://localhost:8080/api/v1/site-domains/ai-usage?companySlug=hc-space-1',
        ], array_column($usageCalls, 'route'));
    }
}

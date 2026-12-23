<?php

declare(strict_types=1);

namespace HaakCo\Custd\Tests;

use HaakCo\Custd\Admin\App\CreateEnvironmentServerCredentialRequest;
use HaakCo\Custd\Admin\AppClient;
use HaakCo\Custd\Admin\Site\MobileErrorIntakeRequest;
use HaakCo\Custd\Admin\Site\MobileErrorKeyCreateRequest;
use HaakCo\Custd\Admin\Site\MobileErrorKeyEnabledRequest;
use HaakCo\Custd\Admin\Site\MobileErrorKeyRotateRequest;
use HaakCo\Custd\Admin\SiteClient;
use PHPUnit\Framework\TestCase;

final class MobileErrorKeysAndCredentialReplaceTest extends TestCase
{
    private const BASE = 'https://api.example.test';

    public function test_create_app_server_credential_sends_the_selected_services(): void
    {
        $calls = [];
        $client = new AppClient(
            self::BASE,
            'token',
            static function (string $method, string $url, mixed $body) use (&$calls): array {
                $calls[] = [$method, $url, json_encode($body, JSON_THROW_ON_ERROR)];

                return ['status' => 201, 'headers' => ['content-type' => 'application/json'], 'body' => self::encode([
                    'app' => 'meridian',
                    'clientId' => 'cred-1',
                    'clientSecret' => 'sec-1',
                    'environmentId' => 'env-1',
                    'scope' => 'apps.audit.write',
                    'scopes' => ['apps.audit.write'],
                    'services' => ['audit'],
                ])];
            },
        );

        $created = $client->createServerCredential('meridian', new CreateEnvironmentServerCredentialRequest(['audit', 'support'], true));

        self::assertSame([['POST', self::BASE . '/api/v1/admin/apps/meridian/server-credentials', '{"services":["audit","support"],"allowSupportErase":true}']], $calls);
        self::assertSame('env-1', $created->environmentId);
        self::assertSame(['audit'], $created->services);
        self::assertSame(['apps.audit.write'], $created->scopes);
    }

    public function test_replace_app_and_environment_server_credentials(): void
    {
        $credPayload = [
            'app' => 'meridian',
            'clientId' => 'cred-new',
            'clientSecret' => 'sec-new',
            'environmentId' => 'env-1',
            'scope' => 'apps.audit.write apps.usage.write',
            'scopes' => ['apps.audit.write', 'apps.usage.write'],
            'services' => ['audit', 'usage'],
        ];
        $minimalCredPayload = [
            'clientId' => 'cred-new-2',
            'clientSecret' => 'sec-new-2',
            'scope' => 'apps.audit.write',
        ];
        $queue = [
            ['status' => 200, 'headers' => ['content-type' => 'application/json'], 'body' => self::encode($credPayload)],
            ['status' => 200, 'headers' => ['content-type' => 'application/json'], 'body' => self::encode($minimalCredPayload)],
        ];
        /** @var list<array{method: string, url: string, body: mixed}> $calls */
        $calls = [];
        $client = new AppClient(
            self::BASE,
            'token',
            static function (string $method, string $url, mixed $body) use (&$queue, &$calls): array {
                $calls[] = ['method' => $method, 'url' => $url, 'body' => $body];

                return array_shift($queue);
            },
        );

        $appCred = $client->replaceServerCredential('meridian', 'cred-old');
        self::assertSame('meridian', $appCred->app);
        self::assertSame('cred-new', $appCred->clientId);
        self::assertSame('sec-new', $appCred->clientSecret);
        self::assertSame('env-1', $appCred->environmentId);
        self::assertSame(['audit', 'usage'], $appCred->services);
        self::assertSame(['apps.audit.write', 'apps.usage.write'], $appCred->scopes);

        $envCred = $client->replaceEnvironmentServerCredential('env-1', 'cred-old-2');
        self::assertNull($envCred->app);
        self::assertNull($envCred->environmentId);
        self::assertSame('cred-new-2', $envCred->clientId);
        self::assertSame('sec-new-2', $envCred->clientSecret);
        self::assertSame([], $envCred->services);
        self::assertSame([], $envCred->scopes);

        self::assertSame('POST', $calls[0]['method']);
        self::assertSame(self::BASE . '/api/v1/admin/apps/meridian/server-credentials/cred-old/replace', $calls[0]['url']);
        self::assertSame('POST', $calls[1]['method']);
        self::assertSame(self::BASE . '/api/v1/admin/environments/env-1/server-credentials/cred-old-2/replace', $calls[1]['url']);
    }

    public function test_mobile_error_key_lifecycle_and_intake_toggle(): void
    {
        $keyPayload = [
            'keyUuid' => 'key-1',
            'siteUuid' => 'site-1',
            'name' => 'iOS Prod',
            'keyPrefix' => 'site_mk_abc123',
            'enabled' => true,
            'expiresAt' => '2026-12-22T00:00:00Z',
            'revokedAt' => null,
            'createdAt' => '2026-12-21T00:00:00Z',
            'updatedAt' => '2026-12-21T00:00:00Z',
        ];
        $newKeyPayload = [
            'keyUuid' => 'key-2',
            'siteUuid' => 'site-1',
            'name' => 'iOS Prod',
            'keyPrefix' => 'site_mk_def456',
            'enabled' => true,
            'createdAt' => '2026-12-21T01:00:00Z',
            'updatedAt' => '2026-12-21T01:00:00Z',
        ];
        $disabledKeyPayload = $newKeyPayload;
        $disabledKeyPayload['enabled'] = false;

        $queue = [
            ['status' => 200, 'headers' => ['content-type' => 'application/json'], 'body' => self::encode(['mobileErrorIntakeEnabled' => true, 'keys' => [$keyPayload]])],
            ['status' => 200, 'headers' => ['content-type' => 'application/json'], 'body' => self::encode(['mobileErrorIntakeEnabled' => false, 'keys' => null])],
            ['status' => 200, 'headers' => ['content-type' => 'application/json'], 'body' => self::encode(['key' => $keyPayload, 'mobileKey' => 'site_mk_plaintext_1'])],
            ['status' => 200, 'headers' => ['content-type' => 'application/json'], 'body' => self::encode(['key' => $newKeyPayload, 'mobileKey' => 'site_mk_plaintext_2', 'previousKey' => $keyPayload])],
            ['status' => 200, 'headers' => ['content-type' => 'application/json'], 'body' => self::encode(['key' => $newKeyPayload, 'mobileKey' => 'site_mk_plaintext_3', 'previousKey' => $keyPayload])],
            ['status' => 200, 'headers' => ['content-type' => 'application/json'], 'body' => self::encode($disabledKeyPayload)],
            ['status' => 204, 'headers' => [], 'body' => ''],
            ['status' => 200, 'headers' => ['content-type' => 'application/json'], 'body' => self::encode(['mobileErrorIntakeEnabled' => false])],
        ];
        /** @var list<array{method: string, url: string, body: mixed}> $calls */
        $calls = [];
        $client = new SiteClient(
            self::BASE,
            'token',
            static function (string $method, string $url, mixed $body) use (&$queue, &$calls): array {
                $calls[] = ['method' => $method, 'url' => $url, 'body' => $body];

                return array_shift($queue);
            },
        );

        $listed = $client->listMobileErrorKeys('site-1', 'acme');
        self::assertTrue($listed->mobileErrorIntakeEnabled);
        self::assertCount(1, $listed->keys);
        self::assertSame('key-1', $listed->keys[0]->keyUuid);
        self::assertSame('site-1', $listed->keys[0]->siteUuid);
        self::assertSame('site_mk_abc123', $listed->keys[0]->keyPrefix);
        self::assertSame('2026-12-22T00:00:00Z', $listed->keys[0]->expiresAt);
        self::assertNull($listed->keys[0]->revokedAt);

        $emptyList = $client->listMobileErrorKeys('site-1');
        self::assertFalse($emptyList->mobileErrorIntakeEnabled);
        self::assertSame([], $emptyList->keys);

        $created = $client->createMobileErrorKey('site-1', new MobileErrorKeyCreateRequest('iOS Prod'), 'acme');
        self::assertSame('site_mk_plaintext_1', $created->mobileKey);
        self::assertSame('key-1', $created->key->keyUuid);
        self::assertSame('site-1', $created->key->siteUuid);

        $rotatedDefault = $client->rotateMobileErrorKey('site-1', 'key-1', new MobileErrorKeyRotateRequest(), 'acme');
        self::assertSame('site_mk_plaintext_2', $rotatedDefault->mobileKey);
        self::assertSame('key-2', $rotatedDefault->key->keyUuid);
        self::assertSame('key-1', $rotatedDefault->previousKey->keyUuid);

        $rotatedZero = $client->rotateMobileErrorKey('site-1', 'key-2', new MobileErrorKeyRotateRequest(0), 'acme');
        self::assertSame('site_mk_plaintext_3', $rotatedZero->mobileKey);

        $disabled = $client->setMobileErrorKeyEnabled('site-1', 'key-2', new MobileErrorKeyEnabledRequest(false), 'acme');
        self::assertFalse($disabled->enabled);
        self::assertSame('key-2', $disabled->keyUuid);

        $client->revokeMobileErrorKey('site-1', 'key-2', 'acme');

        $intake = $client->setMobileErrorIntakeEnabled('site-1', new MobileErrorIntakeRequest(false), 'acme');
        self::assertFalse($intake->mobileErrorIntakeEnabled);

        self::assertSame('GET', $calls[0]['method']);
        self::assertSame(self::BASE . '/api/v1/sites/site-1/mobile-error-keys?companySlug=acme', $calls[0]['url']);
        self::assertSame('GET', $calls[1]['method']);
        self::assertSame(self::BASE . '/api/v1/sites/site-1/mobile-error-keys', $calls[1]['url']);
        self::assertSame('POST', $calls[2]['method']);
        self::assertSame(self::BASE . '/api/v1/sites/site-1/mobile-error-keys?companySlug=acme', $calls[2]['url']);
        self::assertSame(['name' => 'iOS Prod'], $calls[2]['body']);
        self::assertSame('POST', $calls[3]['method']);
        self::assertSame(self::BASE . '/api/v1/sites/site-1/mobile-error-keys/key-1/rotate?companySlug=acme', $calls[3]['url']);
        self::assertSame('{}', $calls[3]['body']);
        self::assertSame('POST', $calls[4]['method']);
        self::assertSame(self::BASE . '/api/v1/sites/site-1/mobile-error-keys/key-2/rotate?companySlug=acme', $calls[4]['url']);
        self::assertSame(['overlapHours' => 0], $calls[4]['body']);
        self::assertSame('PUT', $calls[5]['method']);
        self::assertSame(self::BASE . '/api/v1/sites/site-1/mobile-error-keys/key-2/enabled?companySlug=acme', $calls[5]['url']);
        self::assertSame(['enabled' => false], $calls[5]['body']);
        self::assertSame('DELETE', $calls[6]['method']);
        self::assertSame(self::BASE . '/api/v1/sites/site-1/mobile-error-keys/key-2?companySlug=acme', $calls[6]['url']);
        self::assertSame('PUT', $calls[7]['method']);
        self::assertSame(self::BASE . '/api/v1/sites/site-1/mobile-error-intake?companySlug=acme', $calls[7]['url']);
        self::assertSame(['enabled' => false], $calls[7]['body']);
    }

    public function test_rotate_request_rejects_out_of_range_overlap_hours(): void
    {
        $this->expectException(\InvalidArgumentException::class);
        new MobileErrorKeyRotateRequest(169);
    }

    public function test_rotate_request_rejects_negative_overlap_hours(): void
    {
        $this->expectException(\InvalidArgumentException::class);
        new MobileErrorKeyRotateRequest(-1);
    }

    private static function encode(mixed $value): string
    {
        return json_encode($value, JSON_THROW_ON_ERROR);
    }
}

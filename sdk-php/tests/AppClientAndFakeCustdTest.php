<?php

declare(strict_types=1);

namespace HaakCo\Custd\Tests;

use HaakCo\Custd\Admin\App\AppAuditEvent;
use HaakCo\Custd\Admin\App\AppAuditEventBatch;
use HaakCo\Custd\Admin\App\AppAuditOutcome;
use HaakCo\Custd\Admin\App\AppRealtimeChange;
use HaakCo\Custd\Admin\App\AppRealtimeGrantRequest;
use HaakCo\Custd\Admin\App\AppRealtimePublishBatch;
use HaakCo\Custd\Admin\App\AppUsageBatch;
use HaakCo\Custd\Admin\App\AppUsageFact;
use HaakCo\Custd\Admin\AuthProject\EnvironmentRoleCreateRequest;
use HaakCo\Custd\AppNotifications\CancelNotificationRequest;
use HaakCo\Custd\AppNotifications\SendNotificationRequest;
use HaakCo\Custd\Auth\ApplicationAuthorityRequest;
use HaakCo\Custd\CustdClient;
use HaakCo\Custd\Files\CreateDownloadGrantRequest;
use HaakCo\Custd\Files\UploadFileOptions;
use HaakCo\Custd\Testing\FakeCustd;
use HaakCo\Custd\Testing\FakeCustdUnsupportedRouteException;
use HaakCo\Custd\Testing\FakeTokenOptions;
use PHPUnit\Framework\TestCase;

final class AppClientAndFakeCustdTest extends TestCase
{
    public function testFromEnvironmentNamesEveryMissingRequiredVar(): void
    {
        try {
            CustdClient::fromEnvironment(['CUSTD_API_URL' => 'https://api.custd.test']);
            $this->fail('Expected InvalidArgumentException');
        } catch (\InvalidArgumentException $error) {
            $message = $error->getMessage();
            $this->assertStringNotContainsString('CUSTD_API_URL', $message);
            foreach ([
                'CUSTD_TOKEN_URL',
                'CUSTD_API_AUDIENCE',
                'CUSTD_APP_CLIENT_ID',
                'CUSTD_APP_CLIENT_SECRET',
                'CUSTD_ENVIRONMENT_ID',
            ] as $missing) {
                $this->assertStringContainsString($missing, $message);
            }
        }
    }

    public function testFromEnvironmentAndAppFacadeEndToEndWithFakeCustd(): void
    {
        $fake = new FakeCustd();
        $env = array_merge($fake->environment(), [
            'CUSTD_APPLICATION_NATIVE_AUDIENCE' => 'fake-app-native',
            'CUSTD_ERROR_WRITE_KEY' => 'site_pk_' . str_repeat('a', 48),
        ]);
        $client = CustdClient::fromEnvironment($env, $fake->clientOptions());

        $this->assertSame($fake->config()->environmentId, $client->environmentId());
        $this->assertSame($fake->config()->environmentId, $client->app()->environmentId);
        $this->assertSame('site_pk_' . str_repeat('a', 48), $client->errorWriteKey());

        // Verifier checks tokens minted by FakeCustd.
        $token = $fake->mintToken(new FakeTokenOptions(
            subject: 'user-42',
            organisationId: 'org-1',
            permissions: ['docs:read'],
        ));
        $principal = $client->app()->verifier()->verify($token);
        $this->assertSame('user-42', $principal->subject);
        $this->assertTrue($principal->hasPermission('docs:read'));

        // Authority check uses only the application token.
        $decision = $client->app()->authority()->checkToken(new ApplicationAuthorityRequest($token));
        $this->assertTrue($decision->authorized);
        $this->assertSame('ok', $decision->reason);

        $fake->revokePerson('user-42', 'session_revoked');
        $revoked = $client->app()->authority()->checkToken(new ApplicationAuthorityRequest($token));
        $this->assertFalse($revoked->authorized);
        $this->assertSame('session_revoked', $revoked->reason);

        // Files: upload, list, grant + download, delete.
        $orgId = '0190f1a2-0000-7000-8000-0000000000bb';
        $uploaded = $client->app()->files()->uploadFile(
            $orgId,
            'hello world',
            new UploadFileOptions(
                filename: 'note.txt',
                declaredContentType: 'text/plain',
                idempotencyKey: 'idem-file-1',
            ),
        );
        $this->assertSame('note.txt', $uploaded->originalFilename);
        $this->assertSame(11, $uploaded->byteSize);
        $this->assertSame(1, $client->app()->files()->listFiles($orgId)->total);

        $grant = $client->app()->files()->createDownloadGrant(
            $orgId,
            $uploaded->fileId,
            new CreateDownloadGrantRequest('attachment', 300),
        );
        $downloaded = $client->app()->files()->downloadFile($grant->grantToken);
        $this->assertSame('hello world', $downloaded->bytes);
        $client->app()->files()->deleteFile($orgId, $uploaded->fileId);
        $this->assertSame(0, $client->app()->files()->listFiles($orgId)->total);

        // Notifications: send, status, captured-messages, cancel.
        $envId = $fake->config()->environmentId;
        $sent = $client->app()->notifications()->sendAppNotification(
            $envId,
            new SendNotificationRequest(
                templateKey: 'welcome',
                sourceKey: 'welcome-1',
                recipientEmail: 'ada@example.test',
            ),
        );
        $this->assertSame('welcome-1', $sent->sourceKey);
        $this->assertCount(1, $fake->sentNotifications());
        $status = $client->app()->notifications()->getAppNotificationStatus($envId, 'welcome-1');
        $this->assertSame('queued', $status->state);
        $this->assertSame($envId, $status->environmentId);
        $captured = $client->app()->notifications()->listCapturedMessages($envId);
        $this->assertCount(1, $captured->messages);
        $cancelled = $client->app()->notifications()->cancelAppNotification(
            $envId,
            new CancelNotificationRequest('welcome-1'),
        );
        $this->assertSame('cancelled', $cancelled->state);
        $this->assertNotSame('', $cancelled->cancelledAt);

        // Realtime live updates.
        $published = $client->app()->realtime()->publishChanges(
            $envId,
            new AppRealtimePublishBatch([new AppRealtimeChange('org:1:board', 5)]),
        );
        $this->assertSame(1, $published->accepted);
        $this->assertCount(1, $fake->liveUpdates());
        $rtGrant = $client->app()->realtime()->createGrant(
            $envId,
            new AppRealtimeGrantRequest(['org:1:board'], 120),
        );
        $this->assertStringStartsWith('fake-rt-grant-', $rtGrant->token);
        $this->assertCount(1, $fake->realtimeGrants());
        $this->assertSame('live', $client->app()->realtime()->getStatus($envId)->state);

        // Audit & usage (environment-keyed).
        $auditRes = $client->app()->audit()->recordEnvironmentEvents(
            new AppAuditEventBatch([
                new AppAuditEvent(
                    eventId: 'evt-1',
                    action: 'document.exported',
                    resourceType: 'document',
                    outcome: AppAuditOutcome::SUCCESS,
                    occurredAt: '2026-12-25T10:00:00Z',
                ),
            ]),
        );
        $this->assertSame(1, $auditRes->recorded);
        $this->assertCount(1, $fake->auditEvents());

        $usageRes = $client->app()->usage()->recordEnvironment(
            new AppUsageBatch([
                new AppUsageFact(
                    sequence: 1,
                    meter: 'documents_processed',
                    unit: 'count',
                    quantity: 3,
                    occurredAt: '2026-12-25T10:00:00Z',
                ),
            ]),
        );
        $this->assertSame(1, $usageRes->recorded);
        $this->assertCount(1, $fake->usageFacts());

        // Processing local three-way merge.
        $merged = $client->app()->processing()->threeWayMerge("a\nb", "a\nb-user", "a-new\nb");
        $this->assertSame("a-new\nb-user", $merged->mergedText);
        $this->assertFalse($merged->hasConflicts);

        // Roles.
        $role = $client->adminAuthProjects()->createAuthProjectRole(
            $fake->config()->projectId,
            $fake->config()->environmentId,
            new EnvironmentRoleCreateRequest(slug: 'editor', name: 'Editor', permissions: ['docs:write']),
        );
        $this->assertSame('editor', $role->slug);
        $this->assertCount(1, $client->adminAuthProjects()->listAuthProjectRoles(
            $fake->config()->projectId,
            $fake->config()->environmentId,
        )->roles);
    }

    public function testFakeCustdThrowsClearExceptionOnUnsupportedRoute(): void
    {
        $fake = new FakeCustd();
        $client = $fake->client();

        try {
            $client->adminTenants()->list();
            $this->fail('Expected FakeCustdUnsupportedRouteException');
        } catch (FakeCustdUnsupportedRouteException $error) {
            $this->assertSame('GET', $error->method);
            $this->assertStringContainsString('/api/v1/admin/tenants', $error->path);
            $this->assertStringContainsString('GET /api/v1/admin/tenants', $error->getMessage());
        }
    }
}

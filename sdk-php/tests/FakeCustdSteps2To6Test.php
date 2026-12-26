<?php

declare(strict_types=1);

namespace HaakCo\Custd\Tests;

use HaakCo\Custd\Admin\App\AppAuditEvent;
use HaakCo\Custd\Admin\App\AppAuditEventBatch;
use HaakCo\Custd\Admin\App\AppAuditOutcome;
use HaakCo\Custd\Admin\App\CreateCSVImportRequest;
use HaakCo\Custd\Admin\App\CreateKeyRequest;
use HaakCo\Custd\Admin\App\Document;
use HaakCo\Custd\Admin\App\EntitlementCheckRequest;
use HaakCo\Custd\Admin\App\IndexSearchDocumentsRequest;
use HaakCo\Custd\Admin\App\OrgInvitationCreateRequest;
use HaakCo\Custd\Admin\App\OrgMemberRolesUpdateRequest;
use HaakCo\Custd\Admin\App\ProcessingCsvExportRequest;
use HaakCo\Custd\Admin\App\PublishPDFTemplateRequest;
use HaakCo\Custd\Admin\App\RenderPDFRequest;
use HaakCo\Custd\Admin\App\SearchQueryRequest;
use HaakCo\Custd\Admin\App\UpsertFeatureFlagRequest;
use HaakCo\Custd\Admin\App\UpsertOrgPlanRequest;
use HaakCo\Custd\Admin\App\UpsertPlanRequest;
use HaakCo\Custd\AppNotifications\CreateWebhookRequest;
use HaakCo\Custd\AppNotifications\EmitWebhookRequest;
use HaakCo\Custd\AppNotifications\EnqueueJobRequest;
use HaakCo\Custd\AppNotifications\NotifyRequest;
use HaakCo\Custd\AppNotifications\UpdatePreferencesRequest;
use HaakCo\Custd\CustdClient;
use HaakCo\Custd\Testing\FakeCustd;
use PHPUnit\Framework\TestCase;

final class FakeCustdSteps2To6Test extends TestCase
{
    public function test_steps_2_to_6_end_to_end(): void
    {
        $fake = new FakeCustd();
        $client = $fake->client();
        $app = $client->app();
        $orgId = 'org-1';

        // Step 2: Teams
        $fake->addOrgMember($orgId, ['membershipId' => 'mem-1', 'subject' => 'user-1', 'role' => 'owner']);
        $inv = $app->teams()->createInvitation($orgId, new OrgInvitationCreateRequest(email: 'new@example.com', role: 'member'));
        self::assertNotSame('', $inv->inviteToken);
        $members = $app->teams()->listMembers($orgId);
        self::assertCount(1, $members->members);
        self::assertCount(1, $members->invitations);
        $app->teams()->updateMemberRoles($orgId, 'mem-1', new OrgMemberRolesUpdateRequest(role: 'admin'));
        $orgs = $app->teams()->listPrincipalOrganisations('user-1');
        self::assertCount(1, $orgs->organisations);
        $app->teams()->revokeInvitation($orgId, $inv->invitation->invitationId);
        $app->teams()->removeMember($orgId, 'mem-1');

        // Step 3: Notification Centre
        $notif = $app->inbox()->notify(new NotifyRequest(
            body: 'World',
            eventKey: 'welcome',
            recipientSubject: 'user-1',
            sourceKey: 'src-1',
            title: 'Hello',
        ));
        self::assertNotNull($notif->notificationId);
        $inbox = $app->inbox()->list('user-1', unreadOnly: true);
        self::assertSame(1, $inbox->unreadCount);
        $app->inbox()->markRead('user-1', $notif->notificationId);
        $app->inbox()->markAllRead('user-1');
        $app->inbox()->updatePreferences('user-1', new UpdatePreferencesRequest(quietHoursEnabled: true, timezone: 'UTC'));
        $prefs = $app->inbox()->getPreferences('user-1');
        self::assertTrue($prefs->quietHoursEnabled);

        // Step 4: API Keys, Org Audit, Webhooks, Durable Jobs
        $createdKey = $app->apiKeys()->create($orgId, new CreateKeyRequest(name: 'CI', scopes: ['read']));
        self::assertNotSame('', $createdKey->rawKey);
        self::assertTrue($app->apiKeys()->verify($createdKey->rawKey)->valid);
        $app->apiKeys()->revoke($orgId, $createdKey->key->id);
        self::assertFalse($app->apiKeys()->verify($createdKey->rawKey)->valid);

        $app->audit()->recordEnvironmentEvents(new AppAuditEventBatch([
            new AppAuditEvent(
                eventId: 'ev-1',
                action: 'doc.update',
                resourceType: 'doc',
                outcome: AppAuditOutcome::SUCCESS,
                occurredAt: '2026-01-01T00:00:00Z',
            ),
        ]));
        $orgAudit = $app->audit()->listOrgEvents($orgId, action: 'doc.update');
        self::assertCount(1, $orgAudit->events);

        $wh = $app->webhooks()->create($orgId, new CreateWebhookRequest(events: ['invoice.paid'], url: 'https://customer.example/hook'));
        self::assertNotSame('', $wh->signingSecret);
        $emitted = $app->webhooks()->emit($orgId, new EmitWebhookRequest(eventType: 'invoice.paid', payload: ['id' => '1']));
        self::assertSame(1, $emitted->matchedCount);
        $app->webhooks()->replayDelivery($orgId, $emitted->deliveries[0]->id);
        $app->webhooks()->delete($orgId, $wh->id);

        $job = $app->jobs()->enqueue(new EnqueueJobRequest(jobKey: 'sync', targetUrl: 'https://app.example/jobs/sync'));
        self::assertSame('queued', $job->status);
        self::assertSame('cancelled', $app->jobs()->cancel($job->id)->status);
        self::assertSame('queued', $app->jobs()->retry($job->id)->status);

        // Step 5: Plans, Entitlements, Feature Flags
        $app->entitlements()->upsertPlan('pro', new UpsertPlanRequest(name: 'Pro', features: ['sso'], limits: ['seats' => 5]));
        $app->entitlements()->upsertOrgPlan($orgId, new UpsertOrgPlanRequest(planKey: 'pro'));
        self::assertTrue($app->entitlements()->may($orgId, 'sso'));
        self::assertFalse($app->entitlements()->may($orgId, 'enterprise'));
        $app->featureFlags()->upsert('dark_mode', new UpsertFeatureFlagRequest(defaultEnabled: false, description: 'Dark mode', orgOverrides: [$orgId => true]));
        self::assertTrue($app->featureFlags()->isEnabled($orgId, 'dark_mode'));

        // Step 6: Search, CSV Import/Export, PDF
        $app->search()->indexDocuments($orgId, new IndexSearchDocumentsRequest([
            new Document(body: 'Total $50', docId: 'd1', entityType: 'invoice', requiredPermissions: ['billing.read'], title: 'Acme Invoice'),
        ]));
        $hits = $app->search()->query($orgId, new SearchQueryRequest(query: 'Acme', callerPermissions: ['billing.read']));
        self::assertSame(1, $hits->total);

        $imp = $app->imports()->create($orgId, new CreateCSVImportRequest(csvContent: "email\na@example.com\n", filename: 'contacts.csv'));
        self::assertSame(1, $imp->totalRows);
        $app->imports()->commit($orgId, $imp->importId);
        $app->imports()->undo($orgId, $imp->importId);
        $exported = $app->imports()->exportCsv($orgId, new ProcessingCsvExportRequest(
            columns: ['note'],
            rows: [['note' => '=SUM(A1:A2)']],
            neutralizeFormulas: true,
            filename: 'out.csv',
        ));
        self::assertStringContainsString("'=SUM(A1:A2)", $exported->csv);

        $app->pdf()->publishTemplate(new PublishPDFTemplateRequest(htmlTemplate: '<h1>Hi</h1>', name: 'Invoice', templateKey: 'invoice'));
        $pdf = $app->pdf()->render(new RenderPDFRequest(templateKey: 'invoice'));
        self::assertGreaterThan(0, $pdf->byteSize);
    }

    public function test_entitlements_fail_open_when_custd_unreachable(): void
    {
        $client = CustdClient::fromEnvironment([
            'CUSTD_API_URL' => 'https://api.custd.test',
            'CUSTD_TOKEN_URL' => 'https://api.custd.test/oauth/token',
            'CUSTD_API_AUDIENCE' => 'custd',
            'CUSTD_APP_CLIENT_ID' => 'id',
            'CUSTD_APP_CLIENT_SECRET' => 'secret',
            'CUSTD_ENVIRONMENT_ID' => 'env-1',
        ], [
            'admin_http_client' => static function (): never {
                throw new \RuntimeException('network down');
            },
            'oauth_transport' => static fn (): array => [
                'status' => 200,
                'body' => '{"access_token":"tok","token_type":"Bearer","expires_in":3600}',
                'headers' => ['content-type' => 'application/json'],
            ],
        ]);
        $decision = $client->app()->entitlements()->checkCached('org-1', new EntitlementCheckRequest(feature: 'sso'));
        self::assertTrue($decision->allowed);
        self::assertSame('fail_open_unavailable', $decision->reason);
    }
}

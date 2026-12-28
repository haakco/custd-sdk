<?php

declare(strict_types=1);

namespace HaakCo\Custd\Tests;

use HaakCo\Custd\Admin\AdminProblemException;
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
use HaakCo\Custd\App\AppEntitlementsClient;
use HaakCo\Custd\AppNotifications\CreateWebhookRequest;
use HaakCo\Custd\AppNotifications\EmitWebhookRequest;
use HaakCo\Custd\AppNotifications\EnqueueJobRequest;
use HaakCo\Custd\AppNotifications\RotateSigningSecretRequest;
use HaakCo\Custd\AppNotifications\NotifyRequest;
use HaakCo\Custd\AppNotifications\UpdatePreferencesRequest;
use HaakCo\Custd\CustdClient;
use HaakCo\Custd\Testing\FakeCustd;
use PHPUnit\Framework\TestCase;

final class FakeCustdSteps2To6Test extends TestCase
{
    public function test_an_organisation_change_that_names_nobody_is_refused(): void
    {
        $fake = new FakeCustd();
        $fake->addOrgMember('org-1', ['membershipId' => 'mem-1', 'subject' => 'user-1', 'permissions' => ['read']]);
        $app = $fake->client()->app();
        $attempts = [
            fn () => $app->teams()->createInvitation('org-1', new OrgInvitationCreateRequest(email: 'a@example.com')),
            fn () => $app->teams()->updateMemberRoles('org-1', 'mem-1', new OrgMemberRolesUpdateRequest(role: 'member')),
            fn () => $app->teams()->removeMember('org-1', 'mem-1', ''),
            fn () => $app->apiKeys()->create('org-1', new CreateKeyRequest(name: 'CI', scopes: ['read'])),
            fn () => $app->apiKeys()->create(
                'org-1',
                new CreateKeyRequest(name: 'CI', scopes: ['read', 'write'], actorSubject: 'user-1'),
            ),
        ];
        foreach ($attempts as $attempt) {
            self::assertSame(403, self::refusedStatus($attempt));
        }
        $created = $app->apiKeys()->create(
            'org-1',
            new CreateKeyRequest(name: 'CI', scopes: ['read'], actorSubject: 'user-1'),
        );
        self::assertSame('user-1', $created->key->createdBy);
    }

    public function test_a_plan_in_use_stays_and_the_job_secret_rotates(): void
    {
        $app = (new FakeCustd())->client()->app();
        $app->entitlements()->upsertPlan('pro', new UpsertPlanRequest(name: 'Pro', features: [], limits: []));
        $app->entitlements()->upsertOrgPlan('org-1', new UpsertOrgPlanRequest(planKey: 'pro'));
        self::assertSame(409, self::refusedStatus(fn () => $app->entitlements()->deletePlan('pro')));

        $before = $app->jobs()->signingSecret();
        self::assertNotSame('', $before->signingSecret);
        self::assertNull($before->previousSigningSecret);
        self::assertNull($before->previousSigningSecretExpiresAt);

        $rotated = $app->jobs()->rotateSigningSecret();
        self::assertNotSame($before->signingSecret, $rotated->signingSecret);
        self::assertSame($before->signingSecret, $rotated->previousSigningSecret);
        self::assertNotNull($rotated->previousSigningSecretExpiresAt);
        $expiresAt = strtotime($rotated->previousSigningSecretExpiresAt);
        self::assertIsInt($expiresAt);
        self::assertGreaterThanOrEqual(time() + 86300, $expiresAt);
        self::assertLessThanOrEqual(time() + 86500, $expiresAt);

        $after = $app->jobs()->signingSecret();
        self::assertSame($rotated->signingSecret, $after->signingSecret);
        self::assertSame($before->signingSecret, $after->previousSigningSecret);
        self::assertSame($rotated->previousSigningSecretExpiresAt, $after->previousSigningSecretExpiresAt);

        $debug = print_r($rotated, true);
        self::assertStringNotContainsString($rotated->signingSecret, $debug);
        self::assertStringNotContainsString($before->signingSecret, $debug);
        self::assertSame(2, substr_count($debug, '<redacted>'));

        $rotatedAgain = $app->jobs()->rotateSigningSecret(new RotateSigningSecretRequest(force: true));
        self::assertNotSame($rotated->signingSecret, $rotatedAgain->signingSecret);
        self::assertSame($rotated->signingSecret, $rotatedAgain->previousSigningSecret);
        self::assertNotNull($rotatedAgain->previousSigningSecretExpiresAt);
    }

    /** @param \Closure(): mixed $attempt */
    private static function refusedStatus(\Closure $attempt): int
    {
        try {
            $attempt();
        } catch (AdminProblemException $refused) {
            return $refused->status;
        }

        return 0;
    }

    /**
     * @param \Closure(): mixed $attempt
     * @return array{status: int, code: string}
     */
    private static function refusedProblem(\Closure $attempt): array
    {
        try {
            $attempt();
        } catch (AdminProblemException $refused) {
            return ['status' => $refused->status, 'code' => $refused->problem->code];
        }

        return ['status' => 0, 'code' => ''];
    }

    public function test_team_writes_enforce_g7_authorization_and_role_rank(): void
    {
        $fake = new FakeCustd();
        $app = $fake->client()->app();
        $orgId = 'org-1';
        $otherOrgId = 'org-2';
        $refused = ['status' => 403, 'code' => 'privilege_escalation_refused'];

        $fake->addOrgMember($orgId, [
            'membershipId' => 'mem-admin',
            'subject' => 'admin-1',
            'role' => 'administrator',
            'permissions' => ['*'],
        ]);
        $fake->addOrgMember($orgId, [
            'membershipId' => 'mem-admin-2',
            'subject' => 'admin-2',
            'role' => 'member',
            'roles' => ['member', 'administrator'],
        ]);
        $fake->addOrgMember($orgId, [
            'membershipId' => 'mem-manager',
            'subject' => 'manager-1',
            'role' => 'member',
            'permissions' => ['team.manage', 'read'],
        ]);
        $fake->addOrgMember($orgId, [
            'membershipId' => 'mem-plain',
            'subject' => 'member-1',
            'role' => 'member',
            'permissions' => ['read'],
        ]);
        $fake->addOrgMember($orgId, [
            'membershipId' => 'mem-viewer',
            'subject' => 'viewer-1',
            'role' => 'viewer',
        ]);
        $fake->addOrgMember($orgId, [
            'membershipId' => 'mem-viewer-2',
            'subject' => 'viewer-2',
            'role' => 'viewer',
        ]);
        $fake->addOrgMember($otherOrgId, [
            'membershipId' => 'mem-other-admin',
            'subject' => 'outsider-admin',
            'role' => 'administrator',
            'permissions' => ['*'],
        ]);

        // Seed invitations across built-in roles using an administrator.
        $viewerInv = $app->teams()->createInvitation(
            $orgId,
            new OrgInvitationCreateRequest(email: 'v@example.com', role: 'viewer', actorSubject: 'admin-1'),
        );
        $memberInv = $app->teams()->createInvitation(
            $orgId,
            new OrgInvitationCreateRequest(email: 'm@example.com', role: 'member', actorSubject: 'admin-1'),
        );
        $adminInv = $app->teams()->createInvitation(
            $orgId,
            new OrgInvitationCreateRequest(email: 'a@example.com', role: 'administrator', actorSubject: 'admin-1'),
        );

        // 1. Viewer without team.manage is refused on all 4 team writes, even targeting another viewer.
        foreach ([
            fn () => $app->teams()->createInvitation($orgId, new OrgInvitationCreateRequest(email: 'x@example.com', role: 'viewer', actorSubject: 'viewer-1')),
            fn () => $app->teams()->revokeInvitation($orgId, $viewerInv->invitation->invitationId, 'viewer-1'),
            fn () => $app->teams()->updateMemberRoles($orgId, 'mem-viewer-2', new OrgMemberRolesUpdateRequest(role: 'viewer', actorSubject: 'viewer-1')),
            fn () => $app->teams()->removeMember($orgId, 'mem-viewer-2', 'viewer-1'),
        ] as $attempt) {
            self::assertSame($refused, self::refusedProblem($attempt));
        }

        // 2. Member without team.manage is refused on all 4 team writes targeting viewer or member.
        foreach ([
            fn () => $app->teams()->createInvitation($orgId, new OrgInvitationCreateRequest(email: 'x@example.com', role: 'viewer', actorSubject: 'member-1')),
            fn () => $app->teams()->createInvitation($orgId, new OrgInvitationCreateRequest(email: 'y@example.com', role: 'member', actorSubject: 'member-1')),
            fn () => $app->teams()->revokeInvitation($orgId, $viewerInv->invitation->invitationId, 'member-1'),
            fn () => $app->teams()->revokeInvitation($orgId, $memberInv->invitation->invitationId, 'member-1'),
            fn () => $app->teams()->updateMemberRoles($orgId, 'mem-viewer-2', new OrgMemberRolesUpdateRequest(role: 'member', actorSubject: 'member-1')),
            fn () => $app->teams()->removeMember($orgId, 'mem-viewer-2', 'member-1'),
        ] as $attempt) {
            self::assertSame($refused, self::refusedProblem($attempt));
        }

        // Regular member without team.manage can still create and revoke API keys within their permissions.
        $memberKey = $app->apiKeys()->create($orgId, new CreateKeyRequest(name: 'Member Key', scopes: ['read'], actorSubject: 'member-1'));
        self::assertSame('member-1', $memberKey->key->createdBy);
        $app->apiKeys()->revoke($orgId, $memberKey->key->id, 'member-1');

        // 3. Non-member actorSubject (unknown or administrator of another org) is refused on all 4 team writes.
        foreach (['ghost-user', 'outsider-admin', ''] as $subject) {
            foreach ([
                fn () => $app->teams()->createInvitation($orgId, new OrgInvitationCreateRequest(email: 'x@example.com', role: 'viewer', actorSubject: $subject)),
                fn () => $app->teams()->revokeInvitation($orgId, $viewerInv->invitation->invitationId, $subject),
                fn () => $app->teams()->updateMemberRoles($orgId, 'mem-viewer-2', new OrgMemberRolesUpdateRequest(role: 'viewer', actorSubject: $subject)),
                fn () => $app->teams()->removeMember($orgId, 'mem-viewer-2', $subject),
            ] as $attempt) {
                self::assertSame($refused, self::refusedProblem($attempt));
            }
        }

        // 4. Member WITH team.manage is allowed on viewer/member writes...
        $mgrInv = $app->teams()->createInvitation(
            $orgId,
            new OrgInvitationCreateRequest(email: 'mgr-inv@example.com', role: 'member', actorSubject: 'manager-1'),
        );
        self::assertSame('member', $mgrInv->invitation->role);
        $app->teams()->revokeInvitation($orgId, $mgrInv->invitation->invitationId, 'manager-1');
        $updatedViewer = $app->teams()->updateMemberRoles(
            $orgId,
            'mem-viewer-2',
            new OrgMemberRolesUpdateRequest(role: 'member', actorSubject: 'manager-1'),
        );
        self::assertSame('member', $updatedViewer->role);
        $app->teams()->removeMember($orgId, 'mem-viewer-2', 'manager-1');

        // ...and refused when inviting, granting, revoking, updating, or removing an administrator.
        foreach ([
            fn () => $app->teams()->createInvitation($orgId, new OrgInvitationCreateRequest(email: 'escalate@example.com', role: 'administrator', actorSubject: 'manager-1')),
            fn () => $app->teams()->createInvitation($orgId, new OrgInvitationCreateRequest(email: 'escalate2@example.com', roles: ['member', 'administrator'], actorSubject: 'manager-1')),
            fn () => $app->teams()->revokeInvitation($orgId, $adminInv->invitation->invitationId, 'manager-1'),
            fn () => $app->teams()->updateMemberRoles($orgId, 'mem-plain', new OrgMemberRolesUpdateRequest(role: 'administrator', actorSubject: 'manager-1')),
            fn () => $app->teams()->updateMemberRoles($orgId, 'mem-plain', new OrgMemberRolesUpdateRequest(roles: ['member', 'administrator'], actorSubject: 'manager-1')),
            fn () => $app->teams()->updateMemberRoles($orgId, 'mem-admin', new OrgMemberRolesUpdateRequest(role: 'member', actorSubject: 'manager-1')),
            fn () => $app->teams()->updateMemberRoles($orgId, 'mem-admin-2', new OrgMemberRolesUpdateRequest(role: 'viewer', actorSubject: 'manager-1')),
            fn () => $app->teams()->removeMember($orgId, 'mem-admin', 'manager-1'),
            fn () => $app->teams()->removeMember($orgId, 'mem-admin-2', 'manager-1'),
        ] as $attempt) {
            self::assertSame($refused, self::refusedProblem($attempt));
        }

        // 5. Administrator (via role or roles[]) is allowed on all team writes, including administrator targets.
        $adminInv2 = $app->teams()->createInvitation(
            $orgId,
            new OrgInvitationCreateRequest(email: 'admin-new@example.com', role: 'administrator', actorSubject: 'admin-2'),
        );
        self::assertSame('administrator', $adminInv2->invitation->role);
        $app->teams()->revokeInvitation($orgId, $adminInv2->invitation->invitationId, 'admin-2');
        $app->teams()->revokeInvitation($orgId, $adminInv->invitation->invitationId, 'admin-1');
        $demoted = $app->teams()->updateMemberRoles(
            $orgId,
            'mem-admin-2',
            new OrgMemberRolesUpdateRequest(role: 'member', actorSubject: 'admin-1'),
        );
        self::assertSame('member', $demoted->role);
        $app->teams()->removeMember($orgId, 'mem-admin-2', 'admin-1');
    }

    public function test_steps_2_to_6_end_to_end(): void
    {
        $fake = new FakeCustd();
        $client = $fake->client();
        $app = $client->app();
        $orgId = 'org-1';

        // Step 2: Teams
        $fake->addOrgMember($orgId, [
            'membershipId' => 'mem-1',
            'subject' => 'user-1',
            'role' => 'administrator',
            'permissions' => ['*'],
            'email' => 'ada@example.com',
            'emailVerified' => true,
        ]);
        $fake->addOrgMember($orgId, [
            'membershipId' => 'mem-2',
            'subject' => 'user-2',
            'role' => 'member',
            'email' => 'bob@example.com',
            'emailVerified' => true,
        ]);
        $inv = $app->teams()->createInvitation($orgId, new OrgInvitationCreateRequest(email: 'new@example.com', role: 'member', actorSubject: 'user-1'));
        self::assertNotSame('', $inv->inviteToken);
        $members = $app->teams()->listMembers($orgId);
        self::assertCount(2, $members->members);
        self::assertSame('ada@example.com', $members->members[0]->email);
        self::assertTrue($members->members[0]->emailVerified);
        self::assertCount(1, $members->invitations);
        $app->teams()->updateMemberRoles($orgId, 'mem-2', new OrgMemberRolesUpdateRequest(role: 'viewer', actorSubject: 'user-1'));
        $orgs = $app->teams()->listPrincipalOrganisations('user-1');
        self::assertCount(1, $orgs->organisations);
        $app->teams()->revokeInvitation($orgId, $inv->invitation->invitationId, 'user-1');
        $app->teams()->removeMember($orgId, 'mem-2', 'user-1');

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
        $createdKey = $app->apiKeys()->create($orgId, new CreateKeyRequest(name: 'CI', scopes: ['read'], actorSubject: 'user-1'));
        self::assertNotSame('', $createdKey->rawKey);
        self::assertTrue($app->apiKeys()->verify($createdKey->rawKey)->valid);
        $app->apiKeys()->revoke($orgId, $createdKey->key->id, 'user-1');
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
        $fake->setJobStatus($job->id, 'needs_attention');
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

    public function test_entitlements_401_and_403_never_serve_cache(): void
    {
        foreach ([401, 403] as $status) {
            $state = new class () {
                public string $phase = 'allow';
                public float $now = 1000.0;
            };
            $client = new CustdClient('https://api.custd.test', 'tok', [
                'environment_id' => 'env-1',
                'admin_http_client' => static function () use ($state, $status): array {
                    if ($state->phase === 'allow') {
                        return [
                            'status' => 200,
                            'body' => '{"allowed":true,"reason":"allowed","planKey":"pro","status":"active","cacheTtlSeconds":60}',
                            'headers' => ['content-type' => 'application/json'],
                        ];
                    }

                    return [
                        'status' => $status,
                        'body' => sprintf('{"title":"auth failed","status":%d}', $status),
                        'headers' => ['content-type' => 'application/problem+json'],
                    ];
                },
            ]);
            $entitlements = new AppEntitlementsClient(
                $client->adminApps(),
                'env-1',
                static fn (): float => $state->now,
            );

            $first = $entitlements->checkCached('org-1', new EntitlementCheckRequest(feature: 'sso'));
            self::assertTrue($first->allowed);

            $state->now += 61.0;
            $state->phase = 'denied';

            try {
                $entitlements->checkCached('org-1', new EntitlementCheckRequest(feature: 'sso'));
                self::fail("Expected HTTP {$status} exception");
            } catch (AdminProblemException $e) {
                self::assertSame($status, $e->status);
            }

            try {
                $entitlements->may('org-1', 'sso');
                self::fail("Expected HTTP {$status} exception from may()");
            } catch (AdminProblemException $e) {
                self::assertSame($status, $e->status);
            }
        }
    }

    public function test_entitlements_warm_cache_serves_stale_on_503_and_network_error(): void
    {
        foreach (['503', 'network'] as $mode) {
            $state = new class () {
                public string $phase = 'allow';
                public float $now = 1000.0;
            };
            $client = new CustdClient('https://api.custd.test', 'tok', [
                'environment_id' => 'env-1',
                'admin_http_client' => static function () use ($state, $mode): array {
                    if ($state->phase === 'allow') {
                        return [
                            'status' => 200,
                            'body' => '{"allowed":true,"reason":"allowed","planKey":"pro","status":"active","cacheTtlSeconds":60}',
                            'headers' => ['content-type' => 'application/json'],
                        ];
                    }
                    if ($mode === '503') {
                        return [
                            'status' => 503,
                            'body' => '{"title":"unavailable","status":503}',
                            'headers' => ['content-type' => 'application/problem+json'],
                        ];
                    }

                    throw new \RuntimeException('network down');
                },
            ]);
            $entitlements = new AppEntitlementsClient(
                $client->adminApps(),
                'env-1',
                static fn (): float => $state->now,
            );

            $first = $entitlements->checkCached('org-1', new EntitlementCheckRequest(feature: 'sso'));
            self::assertTrue($first->allowed);

            $state->now += 61.0;
            $state->phase = 'outage';

            $stale = $entitlements->checkCached('org-1', new EntitlementCheckRequest(feature: 'sso'));
            self::assertTrue($stale->allowed);
            self::assertSame('stale_cache_unavailable', $stale->reason);
            self::assertTrue($entitlements->may('org-1', 'sso'));
        }
    }

    public function test_entitlements_report_an_outage_instead_of_an_expired_denial_and_stay_bounded(): void
    {
        $state = new class () {
            public int $status = 200;
            public int $calls = 0;
            public float $now = 1000.0;
        };
        $client = new CustdClient('https://api.custd.test', 'tok', [
            'environment_id' => 'env-1',
            'admin_http_client' => static function () use ($state): array {
                $state->calls++;

                return [
                    'status' => $state->status,
                    'body' => $state->status === 200
                        ? '{"allowed":false,"reason":"not_in_plan","planKey":"pro","status":"active","cacheTtlSeconds":60}'
                        : '{"status":503}',
                    'headers' => ['content-type' => 'application/json'],
                ];
            },
        ]);
        $entitlements = new AppEntitlementsClient($client->adminApps(), 'env-1', static fn (): float => $state->now);
        $check = static fn (int $usage) => $entitlements->checkCached(
            'org-1',
            new EntitlementCheckRequest(limitKey: 'seats', currentUsage: $usage),
        );

        for ($usage = 0; $usage <= 10_000; $usage++) {
            $check($usage);
        }
        $state->calls = 0;
        $check(10_000);
        self::assertSame(0, $state->calls);
        $check(0);
        self::assertSame(1, $state->calls);

        $state->status = 503;
        $state->now += 61.0;
        $this->expectException(AdminProblemException::class);
        $check(10_000);
    }

    public function test_entitlements_cold_cache_fails_closed_on_503_and_network_error(): void
    {
        foreach (['503', 'network'] as $mode) {
            $client = new CustdClient('https://api.custd.test', 'tok', [
                'environment_id' => 'env-1',
                'admin_http_client' => static function () use ($mode): array {
                    if ($mode === '503') {
                        return [
                            'status' => 503,
                            'body' => '{"title":"unavailable","status":503}',
                            'headers' => ['content-type' => 'application/problem+json'],
                        ];
                    }

                    throw new \RuntimeException('network down');
                },
            ]);

            $threw = false;
            try {
                $client->app()->entitlements()->checkCached('org-1', new EntitlementCheckRequest(feature: 'sso'));
            } catch (\RuntimeException) {
                $threw = true;
            }
            self::assertTrue($threw, "Expected cold-cache fail-closed exception for mode={$mode}");

            $mayThrew = false;
            try {
                $client->app()->entitlements()->may('org-1', 'sso');
            } catch (\RuntimeException) {
                $mayThrew = true;
            }
            self::assertTrue($mayThrew, "Expected may() cold-cache fail-closed exception for mode={$mode}");
        }
    }

    public function test_fake_custd_notify_realistic_routing_and_quiet_hours(): void
    {
        $fake = new FakeCustd();
        $app = $fake->client()->app();

        // Email missing recipientEmail skips and falls through to SMS, returning queued.
        $smsFallback = $app->inbox()->notify(new NotifyRequest(
            body: 'Appointment tomorrow',
            eventKey: 'appointment.reminder',
            recipientSubject: 'patient-1',
            sourceKey: 'src-sms-1',
            title: 'Reminder',
            preferredChannels: ['email', 'sms'],
            recipientPhone: '+27820001111',
        ));
        self::assertSame('queued', $smsFallback->status);
        self::assertSame('sms', $smsFallback->chosenChannel);
        self::assertNotNull($smsFallback->notificationId);
        self::assertNotSame('', $smsFallback->notificationId);
        self::assertCount(2, $smsFallback->attempts);
        self::assertSame('email', $smsFallback->attempts[0]->channel);
        self::assertSame('skipped', $smsFallback->attempts[0]->outcome);
        self::assertSame('missing_recipient_email', $smsFallback->attempts[0]->reason);
        self::assertSame('sms', $smsFallback->attempts[1]->channel);
        self::assertSame('queued', $smsFallback->attempts[1]->outcome);
        self::assertSame($smsFallback->notificationId, $smsFallback->attempts[1]->deliveryId);

        // Email succeeds with status="queued".
        $emailQueued = $app->inbox()->notify(new NotifyRequest(
            body: 'Appointment tomorrow',
            eventKey: 'appointment.reminder',
            recipientSubject: 'patient-2',
            sourceKey: 'src-email-1',
            title: 'Reminder',
            preferredChannels: ['email'],
            recipientEmail: 'patient@example.com',
        ));
        self::assertSame('queued', $emailQueued->status);
        self::assertSame('email', $emailQueued->chosenChannel);
        self::assertNotNull($emailQueued->notificationId);
        self::assertCount(1, $emailQueued->attempts);
        self::assertSame('queued', $emailQueued->attempts[0]->outcome);
        self::assertSame($emailQueued->notificationId, $emailQueued->attempts[0]->deliveryId);

        // Missing templateKey and body skips all channels and returns failed with empty chosenChannel/notificationId.
        $failed = $app->inbox()->notify(new NotifyRequest(
            body: '',
            eventKey: 'appointment.reminder',
            recipientSubject: 'patient-3',
            sourceKey: 'src-fail-1',
            title: 'Reminder',
            preferredChannels: ['email', 'sms'],
            recipientEmail: 'patient@example.com',
            recipientPhone: '+27820001111',
        ));
        self::assertSame('failed', $failed->status);
        self::assertSame('', $failed->chosenChannel);
        self::assertSame('', $failed->notificationId);
        self::assertCount(2, $failed->attempts);
        self::assertSame('missing_template', $failed->attempts[0]->reason);
        self::assertSame('missing_template', $failed->attempts[1]->reason);

        // in_app delivers immediately with deliveryId == notificationId.
        $inApp = $app->inbox()->notify(new NotifyRequest(
            body: 'Hello',
            eventKey: 'welcome',
            recipientSubject: 'patient-4',
            sourceKey: 'src-inapp-1',
            title: 'Welcome',
            preferredChannels: ['in_app'],
        ));
        self::assertSame('delivered', $inApp->status);
        self::assertSame('in_app', $inApp->chosenChannel);
        self::assertNotNull($inApp->notificationId);
        self::assertCount(1, $inApp->attempts);
        self::assertSame('delivered', $inApp->attempts[0]->outcome);
        self::assertSame($inApp->notificationId, $inApp->attempts[0]->deliveryId);

        // Quiet hours (non-urgent) schedules at most one external channel (never both email and sms).
        $qhStart = gmdate('H:i', time() - 3600);
        $qhEnd = gmdate('H:i', time() + 7200);
        $app->inbox()->updatePreferences('patient-quiet', new UpdatePreferencesRequest(
            quietHoursEnabled: true,
            timezone: 'UTC',
            quietHoursEnd: $qhEnd,
            quietHoursStart: $qhStart,
        ));
        $quietRes = $app->inbox()->notify(new NotifyRequest(
            body: 'See you soon',
            eventKey: 'appointment.reminder',
            recipientSubject: 'patient-quiet',
            sourceKey: 'src-quiet-1',
            title: 'Reminder',
            preferredChannels: ['email', 'sms'],
            recipientEmail: 'quiet@example.com',
            recipientPhone: '+27820002222',
        ));
        self::assertSame('deferred_quiet_hours', $quietRes->status);
        self::assertNotNull($quietRes->delayedUntil);
        self::assertSame('email', $quietRes->chosenChannel);
        $deferred = array_values(array_filter(
            $quietRes->attempts,
            static fn ($a): bool => $a->outcome === 'deferred_quiet_hours',
        ));
        self::assertCount(1, $deferred);
        self::assertSame('email', $deferred[0]->channel);

        // Urgent bypasses quiet hours and immediately queues email.
        $urgentRes = $app->inbox()->notify(new NotifyRequest(
            body: 'Act now',
            eventKey: 'security.alert',
            recipientSubject: 'patient-quiet',
            sourceKey: 'src-quiet-urgent',
            title: 'Urgent',
            preferredChannels: ['email', 'sms'],
            recipientEmail: 'quiet@example.com',
            recipientPhone: '+27820002222',
            urgent: true,
        ));
        self::assertSame('queued', $urgentRes->status);
        self::assertSame('email', $urgentRes->chosenChannel);
    }
}

<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Services\MemoryTaskStore;
use App\Services\TaskService;
use App\Services\TaskStore;
use HaakCo\Custd\CustdClient;
use HaakCo\Custd\Testing\FakeCustd;
use HaakCo\Custd\Testing\FakeTokenOptions;
use Tests\TestCase;

final class TaskApiTest extends TestCase
{
    private FakeCustd $fake;

    protected function setUp(): void
    {
        parent::setUp();

        $this->fake = new FakeCustd();
        $client = $this->fake->client();
        $store = new MemoryTaskStore();

        $this->app->instance(CustdClient::class, $client);
        $this->app->instance(TaskStore::class, $store);
        $this->app->instance(TaskService::class, new TaskService($client, $store));
    }

    public function testHealthzReportsStorageDriver(): void
    {
        $response = $this->getJson('/healthz');

        $response->assertOk()->assertExactJson([
            'ok' => true,
            'storage' => 'memory',
        ]);
    }

    public function testRejectsMissingOrInvalidBearerToken(): void
    {
        $this->getJson('/api/tasks')->assertUnauthorized();
        $this->withHeader('Authorization', 'Bearer not-a-jwt')
            ->getJson('/api/tasks')
            ->assertUnauthorized();
    }

    public function testFullTaskLifecycleOrgIsolationAttachmentsAndReminders(): void
    {
        $adminA = $this->fake->mintToken(new FakeTokenOptions(
            subject: 'user-alpha',
            organisationId: 'org-alpha',
            role: 'administrator',
            roles: ['administrator'],
        ));
        $memberB = $this->fake->mintToken(new FakeTokenOptions(
            subject: 'user-beta',
            organisationId: 'org-beta',
            role: 'member',
            roles: ['member'],
        ));

        // 1. /api/me returns verified principal claims.
        $this->withToken($adminA)
            ->getJson('/api/me')
            ->assertOk()
            ->assertJson([
                'subject' => 'user-alpha',
                'organisationId' => 'org-alpha',
                'role' => 'administrator',
                'roles' => ['administrator'],
            ]);

        // 2. Create a task in org-alpha.
        $createRes = $this->withToken($adminA)
            ->postJson('/api/tasks', ['title' => 'Ship Laravel 12 starter']);
        $createRes->assertCreated()->assertJson([
            'task' => [
                'organisationId' => 'org-alpha',
                'title' => 'Ship Laravel 12 starter',
                'completed' => false,
                'createdBy' => 'user-alpha',
            ],
        ]);
        $taskId = (string) $createRes->json('task.id');
        $this->assertNotSame('', $taskId);

        // 3. Toggle completion via POST /api/tasks/{id}/complete and PATCH /api/tasks/{id}.
        $this->withToken($adminA)
            ->postJson("/api/tasks/{$taskId}/complete")
            ->assertOk()
            ->assertJson(['task' => ['id' => $taskId, 'completed' => true]]);

        $this->withToken($adminA)
            ->patchJson("/api/tasks/{$taskId}", ['completed' => false, 'title' => 'Ship verified Laravel starter'])
            ->assertOk()
            ->assertJson([
                'task' => [
                    'id' => $taskId,
                    'title' => 'Ship verified Laravel starter',
                    'completed' => false,
                ],
            ]);

        // 4. Upload an attachment via raw body + X-Filename and issue a download grant.
        $uploadRes = $this->call(
            'POST',
            "/api/tasks/{$taskId}/attachment",
            [],
            [],
            [],
            $this->transformHeadersToServerVars([
                'Authorization' => 'Bearer ' . $adminA,
                'X-Filename' => 'checklist.txt',
                'Content-Type' => 'text/plain',
            ]),
            "item 1\nitem 2\n",
        );
        $uploadRes->assertOk()->assertJson([
            'task' => [
                'id' => $taskId,
                'attachmentFilename' => 'checklist.txt',
            ],
        ]);
        $this->assertNotEmpty($uploadRes->json('task.attachmentFileId'));

        $this->withToken($adminA)
            ->getJson("/api/tasks/{$taskId}/attachment")
            ->assertOk()
            ->assertJsonStructure(['downloadUrl']);

        // 5. Send a task reminder email via /remind (200) and /notify (202 admin-only).
        $remindRes = $this->withToken($adminA)
            ->postJson("/api/tasks/{$taskId}/remind", ['recipientEmail' => 'ops@alpha.test']);
        $remindRes->assertOk()->assertJsonStructure(['notificationId']);
        $this->assertNotEmpty($remindRes->json('notificationId'));

        $notifyRes = $this->withToken($adminA)
            ->postJson("/api/tasks/{$taskId}/notify", ['recipientEmail' => 'ops@alpha.test']);
        $notifyRes->assertStatus(202)->assertJson(['status' => 'queued']);

        // 6. Organisation B cannot see, toggle, patch, remind, notify, or delete Organisation A's task.
        $this->withToken($memberB)
            ->getJson('/api/tasks')
            ->assertOk()
            ->assertExactJson(['tasks' => []]);

        $this->withToken($memberB)
            ->patchJson("/api/tasks/{$taskId}", ['completed' => true])
            ->assertNotFound();

        $this->withToken($memberB)
            ->postJson("/api/tasks/{$taskId}/remind", ['recipientEmail' => 'ops@beta.test'])
            ->assertNotFound();

        $this->withToken($memberB)
            ->postJson("/api/tasks/{$taskId}/notify", ['recipientEmail' => 'ops@beta.test'])
            ->assertForbidden();

        $this->withToken($memberB)
            ->deleteJson("/api/tasks/{$taskId}")
            ->assertForbidden();

        // 7. Administrator in org-alpha can delete the task.
        $this->withToken($adminA)
            ->deleteJson("/api/tasks/{$taskId}")
            ->assertNoContent();

        $this->withToken($adminA)
            ->getJson('/api/tasks')
            ->assertOk()
            ->assertExactJson(['tasks' => []]);
    }

    public function testImportedRowsBecomeTasksOnceAndUndoRemovesThem(): void
    {
        $this->withToken($this->fake->mintToken(new FakeTokenOptions(
            subject: 'user-alpha',
            organisationId: 'org-alpha',
            role: 'member',
            roles: ['member'],
        )));

        $importId = $this->postJson('/api/custd/csv-imports', [
            'filename' => 't.csv',
            'csvContent' => "title\nPack boxes\nCall the bank\n",
        ])->assertCreated()->json('importId');
        $this->postJson("/api/custd/csv-imports/{$importId}/commit", ['skipInvalid' => true])->assertOk();
        $this->postJson("/api/custd/csv-imports/{$importId}/commit", ['skipInvalid' => true])->assertOk();

        $tasks = $this->getJson('/api/tasks')->assertOk()->json('tasks');
        $this->assertEqualsCanonicalizing(['Pack boxes', 'Call the bank'], array_column($tasks, 'title'));
        $this->assertSame(['org-alpha', 'org-alpha'], array_column($tasks, 'organisationId'));
        $this->assertSame(['user-alpha', 'user-alpha'], array_column($tasks, 'createdBy'));

        $this->post("/api/custd/csv-imports/{$importId}/undo")->assertOk();
        $this->getJson('/api/tasks')->assertOk()->assertExactJson(['tasks' => []]);
    }

    public function testPatchRejectsMalformedJsonNonStringTitleAndNonBooleanCompleted(): void
    {
        $admin = $this->fake->mintToken(new FakeTokenOptions(
            subject: 'user-alpha',
            organisationId: 'org-alpha',
            role: 'administrator',
            roles: ['administrator'],
        ));

        $taskId = (string) $this->withToken($admin)
            ->postJson('/api/tasks', ['title' => 'Original'])
            ->assertCreated()
            ->json('task.id');

        // Malformed JSON returns 400.
        $this->call(
            'PATCH',
            "/api/tasks/{$taskId}",
            [],
            [],
            [],
            $this->transformHeadersToServerVars([
                'Authorization' => 'Bearer ' . $admin,
                'Content-Type' => 'application/json',
            ]),
            '{not valid json',
        )->assertStatus(400);

        // Non-string title values return 400.
        foreach ([123, null, true, ['nested']] as $badTitle) {
            $this->withToken($admin)
                ->patchJson("/api/tasks/{$taskId}", ['title' => $badTitle])
                ->assertStatus(400);
        }

        // Non-boolean completed values return 400.
        foreach (['yes', 1, null, ['true']] as $badCompleted) {
            $this->withToken($admin)
                ->patchJson("/api/tasks/{$taskId}", ['completed' => $badCompleted])
                ->assertStatus(400);
        }
    }

    public function testAttachmentUploadEnforcesTenMiBLimit(): void
    {
        $admin = $this->fake->mintToken(new FakeTokenOptions(
            subject: 'user-alpha',
            organisationId: 'org-alpha',
            role: 'administrator',
            roles: ['administrator'],
        ));

        $taskId = (string) $this->withToken($admin)
            ->postJson('/api/tasks', ['title' => 'Large file check'])
            ->assertCreated()
            ->json('task.id');

        $oversizeRaw = str_repeat('a', (10 * 1024 * 1024) + 64);
        $this->call(
            'POST',
            "/api/tasks/{$taskId}/attachment",
            [],
            [],
            [],
            $this->transformHeadersToServerVars([
                'Authorization' => 'Bearer ' . $admin,
                'X-Filename' => 'huge.bin',
                'Content-Type' => 'application/octet-stream',
            ]),
            $oversizeRaw,
        )->assertStatus(413);

        $oversizeBase64 = base64_encode(str_repeat('b', (10 * 1024 * 1024) + 3));
        $this->withToken($admin)
            ->postJson("/api/tasks/{$taskId}/attachment", [
                'filename' => 'huge-b64.bin',
                'contentType' => 'application/octet-stream',
                'contentBase64' => $oversizeBase64,
            ])
            ->assertStatus(413);
    }

    public function testDailyDigestCommandAndScheduleRun(): void
    {
        $adminA = $this->fake->mintToken(new FakeTokenOptions(
            subject: 'user-alpha',
            organisationId: 'org-alpha',
            role: 'administrator',
            roles: ['administrator'],
        ));
        $memberB = $this->fake->mintToken(new FakeTokenOptions(
            subject: 'user-beta',
            organisationId: 'org-beta',
            role: 'member',
            roles: ['member'],
        ));

        $t1 = (string) $this->withToken($adminA)->postJson('/api/tasks', ['title' => 'Open A'])->assertCreated()->json('task.id');
        $t2 = (string) $this->withToken($adminA)->postJson('/api/tasks', ['title' => 'Done A'])->assertCreated()->json('task.id');
        $this->withToken($adminA)->postJson("/api/tasks/{$t2}/complete")->assertOk();
        $this->withToken($memberB)->postJson('/api/tasks', ['title' => 'Open B'])->assertCreated();
        $this->assertNotSame('', $t1);

        $exitCode = \Illuminate\Support\Facades\Artisan::call('app:daily-digest');
        $this->assertSame(0, $exitCode);
        $digestOutput = trim(\Illuminate\Support\Facades\Artisan::output());
        $decoded = json_decode($digestOutput, true, 512, JSON_THROW_ON_ERROR);
        $this->assertSame('daily_digest', $decoded['event']);
        $this->assertSame('memory', $decoded['storage']);
        $this->assertSame(3, $decoded['totalTasks']);
        $this->assertSame(2, $decoded['openTasks']);
        $this->assertSame(1, $decoded['completedTasks']);
        $this->assertSame(0, $decoded['notified']);
        $this->assertSame([
            ['organisationId' => 'org-alpha', 'openCount' => 1, 'completedCount' => 1, 'totalCount' => 2],
            ['organisationId' => 'org-beta', 'openCount' => 1, 'completedCount' => 0, 'totalCount' => 1],
        ], $decoded['organisations']);

        // With --recipient, delivers digest email via FakeCustd.
        $notifiedExit = \Illuminate\Support\Facades\Artisan::call('app:daily-digest', ['--recipient' => 'ops@alpha.test']);
        $this->assertSame(0, $notifiedExit);
        $notifiedDecoded = json_decode(trim(\Illuminate\Support\Facades\Artisan::output()), true, 512, JSON_THROW_ON_ERROR);
        $this->assertSame(1, $notifiedDecoded['notified']);

        // `php artisan schedule:run` executes app:daily-digest cleanly.
        $scheduleExit = \Illuminate\Support\Facades\Artisan::call('schedule:run');
        $scheduleOutput = \Illuminate\Support\Facades\Artisan::output();
        $this->assertSame(0, $scheduleExit);
        $this->assertStringContainsString('app:daily-digest', $scheduleOutput);
        $this->assertStringNotContainsString('No scheduled commands are ready to run', $scheduleOutput);
    }
}

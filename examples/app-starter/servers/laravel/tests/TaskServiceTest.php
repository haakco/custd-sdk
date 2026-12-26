<?php

declare(strict_types=1);

namespace App\Tests;

use App\TaskService;
use HaakCo\Custd\CustdClient;
use HaakCo\Custd\Testing\FakeCustd;
use HaakCo\Custd\Testing\FakeTokenOptions;
use PHPUnit\Framework\TestCase;

final class TaskServiceTest extends TestCase
{
    public function testEnforcesOrgIsolationAttachmentsAndAdminNotifications(): void
    {
        $fake = new FakeCustd();
        $client = CustdClient::fromEnvironment($fake->environment(), $fake->clientOptions());
        $service = new TaskService($client);

        $adminA = $service->verifyBearer('Bearer ' . $fake->mintToken(new FakeTokenOptions(
            subject: 'user-alpha',
            organisationId: 'org-alpha',
            role: 'administrator',
            roles: ['administrator'],
        )));
        $memberB = $service->verifyBearer('Bearer ' . $fake->mintToken(new FakeTokenOptions(
            subject: 'user-beta',
            organisationId: 'org-beta',
            role: 'member',
            roles: ['member'],
        )));

        $task = $service->createTask($adminA, 'Ship starter');
        $attached = $service->attachFile($adminA, $task['id'], 'notes.txt', 'text/plain', 'hello');
        $this->assertSame('notes.txt', $attached['attachmentFilename']);

        $sent = $service->sendTaskReminder($adminA, $task['id'], 'ops@alpha.test');
        $this->assertSame("task-reminder:{$task['id']}:ops@alpha.test", $sent->sourceKey);
        $this->assertCount(1, $fake->sentNotifications());

        // Org B cannot see Org A's tasks or trigger admin notifications.
        $this->assertSame([], $service->listTasks($memberB));
        $this->expectExceptionMessage('administrator_required');
        $service->sendTaskReminder($memberB, $task['id'], 'ops@beta.test');
    }
}

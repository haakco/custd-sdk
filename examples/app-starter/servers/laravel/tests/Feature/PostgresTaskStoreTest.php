<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Services\PostgresTaskStore;
use App\Services\TaskRecord;
use Illuminate\Support\Facades\Config;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

final class PostgresTaskStoreTest extends TestCase
{
    public function testPersistsAndIsolatesTasksInRealPostgres(): void
    {
        $dsn = trim((string) (getenv('DATABASE_URL') ?: getenv('TEST_DATABASE_URL') ?: ''));
        if ($dsn === '') {
            $this->markTestSkipped('Set DATABASE_URL or TEST_DATABASE_URL to run real PostgreSQL persistence tests.');
        }

        Config::set('database.connections.pgsql.url', $dsn);
        DB::purge('pgsql');
        $connection = DB::connection('pgsql');

        $migrationPath = dirname(__DIR__, 4) . '/migrations/001_tasks.sql';
        $sql = (string) file_get_contents($migrationPath);
        $connection->unprepared($sql);

        $orgA = 'org-pg-a-' . bin2hex(random_bytes(4));
        $orgB = 'org-pg-b-' . bin2hex(random_bytes(4));
        $taskId = 'task-pg-' . bin2hex(random_bytes(6));

        $store = new PostgresTaskStore($connection);
        $now = gmdate('Y-m-d\TH:i:s\Z');

        try {
            $store->create(new TaskRecord(
                id: $taskId,
                organisationId: $orgA,
                title: 'Persist in PostgreSQL',
                completed: false,
                createdBy: 'user-pg-admin',
                createdAt: $now,
                updatedAt: $now,
            ));

            // Fresh store instance reads back from PostgreSQL.
            $fresh = new PostgresTaskStore(DB::connection('pgsql'));
            $this->assertSame('postgres', $fresh->storageDriver());

            $orgATasks = $fresh->listForOrganisation($orgA);
            $this->assertCount(1, $orgATasks);
            $this->assertSame('Persist in PostgreSQL', $orgATasks[0]->title);
            $this->assertFalse($orgATasks[0]->completed);

            // Strict organisation isolation.
            $this->assertSame([], $fresh->listForOrganisation($orgB));
            $this->assertNull($fresh->get($orgB, $taskId));
            $this->assertFalse($fresh->delete($orgB, $taskId));

            // Completion toggle & attachment persist.
            $toggled = $fresh->toggleComplete($orgA, $taskId, gmdate('Y-m-d\TH:i:s\Z'));
            $this->assertNotNull($toggled);
            $this->assertTrue($toggled->completed);

            $attached = $fresh->setAttachment($orgA, $taskId, 'file-123', 'report.pdf', gmdate('Y-m-d\TH:i:s\Z'));
            $this->assertNotNull($attached);
            $this->assertSame('file-123', $attached->attachmentFileId);
            $this->assertSame('report.pdf', $attached->attachmentFilename);

            $reloaded = $fresh->get($orgA, $taskId);
            $this->assertNotNull($reloaded);
            $this->assertTrue($reloaded->completed);
            $this->assertSame('report.pdf', $reloaded->attachmentFilename);

            $this->assertTrue($fresh->delete($orgA, $taskId));
            $this->assertNull($fresh->get($orgA, $taskId));

            // Imported tasks are stored once and removed only for their own organisation.
            $imported = new TaskRecord("task-import-{$orgA}-1", $orgA, 'Imported', false, 'user-pg-admin', $now, $now);
            $fresh->createMissing([$imported]);
            $fresh->createMissing([$imported]);
            $fresh->deleteByIdPrefix($orgB, "task-import-{$orgA}-");
            $this->assertCount(1, $fresh->listForOrganisation($orgA));
            $fresh->deleteByIdPrefix($orgA, "task-import-{$orgA}-");
            $this->assertSame([], $fresh->listForOrganisation($orgA));
        } finally {
            $connection->delete('DELETE FROM tasks WHERE organisation_id IN (?, ?)', [$orgA, $orgB]);
        }
    }
}

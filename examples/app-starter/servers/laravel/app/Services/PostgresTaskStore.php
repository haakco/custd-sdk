<?php

declare(strict_types=1);

namespace App\Services;

use Illuminate\Database\ConnectionInterface;

/**
 * PostgreSQL-backed TaskStore using Laravel's pgsql connection against migrations/001_tasks.sql.
 */
final class PostgresTaskStore implements TaskStore
{
    public function __construct(private readonly ConnectionInterface $db)
    {
    }

    public function storageDriver(): string
    {
        return 'postgres';
    }

    public function listForOrganisation(string $organisationId): array
    {
        $rows = $this->db->select(
            'SELECT id, organisation_id, title, completed, attachment_file_id, attachment_filename,
                    created_by, created_at, updated_at
             FROM tasks
             WHERE organisation_id = ?
             ORDER BY created_at DESC',
            [$organisationId],
        );

        return array_map(self::hydrate(...), $rows);
    }

    public function summarizeByOrganisation(): array
    {
        $rows = $this->db->select(
            'SELECT organisation_id,
                    COUNT(*) FILTER (WHERE NOT completed) AS open_count,
                    COUNT(*) FILTER (WHERE completed) AS completed_count
             FROM tasks
             GROUP BY organisation_id
             ORDER BY organisation_id ASC',
        );

        return array_map(static function (object $row): OrgDigest {
            $open = (int) $row->open_count;
            $completed = (int) $row->completed_count;

            return new OrgDigest(
                organisationId: (string) $row->organisation_id,
                openCount: $open,
                completedCount: $completed,
                totalCount: $open + $completed,
            );
        }, $rows);
    }

    public function get(string $organisationId, string $taskId): ?TaskRecord
    {
        $row = $this->db->selectOne(
            'SELECT id, organisation_id, title, completed, attachment_file_id, attachment_filename,
                    created_by, created_at, updated_at
             FROM tasks
             WHERE id = ? AND organisation_id = ?',
            [$taskId, $organisationId],
        );

        return $row !== null ? self::hydrate($row) : null;
    }

    public function create(TaskRecord $task): TaskRecord
    {
        $this->db->table('tasks')->insert(self::columns($task));

        return $task;
    }

    public function createMissing(array $tasks): void
    {
        $this->db->table('tasks')->insertOrIgnore(array_map(self::columns(...), $tasks));
    }

    public function deleteByIdPrefix(string $organisationId, string $idPrefix): void
    {
        $this->db->delete(
            'DELETE FROM tasks WHERE organisation_id = ? AND starts_with(id, ?)',
            [$organisationId, $idPrefix],
        );
    }

    public function toggleComplete(string $organisationId, string $taskId, string $updatedAt): ?TaskRecord
    {
        $row = $this->db->selectOne(
            'UPDATE tasks
             SET completed = NOT completed, updated_at = ?
             WHERE id = ? AND organisation_id = ?
             RETURNING id, organisation_id, title, completed, attachment_file_id, attachment_filename,
                       created_by, created_at, updated_at',
            [$updatedAt, $taskId, $organisationId],
        );

        return $row !== null ? self::hydrate($row) : null;
    }

    public function update(
        string $organisationId,
        string $taskId,
        ?string $title,
        ?bool $completed,
        string $updatedAt,
    ): ?TaskRecord {
        $existing = $this->get($organisationId, $taskId);
        if ($existing === null) {
            return null;
        }

        $nextTitle = $title ?? $existing->title;
        $nextCompleted = $completed ?? $existing->completed;

        $this->db->table('tasks')
            ->where('id', $taskId)
            ->where('organisation_id', $organisationId)
            ->update([
                'title' => $nextTitle,
                'completed' => $nextCompleted,
                'updated_at' => $updatedAt,
            ]);

        return $this->get($organisationId, $taskId);
    }

    public function setAttachment(
        string $organisationId,
        string $taskId,
        string $fileId,
        string $filename,
        string $updatedAt,
    ): ?TaskRecord {
        $row = $this->db->selectOne(
            'UPDATE tasks
             SET attachment_file_id = ?, attachment_filename = ?, updated_at = ?
             WHERE id = ? AND organisation_id = ?
             RETURNING id, organisation_id, title, completed, attachment_file_id, attachment_filename,
                       created_by, created_at, updated_at',
            [$fileId, $filename, $updatedAt, $taskId, $organisationId],
        );

        return $row !== null ? self::hydrate($row) : null;
    }

    public function delete(string $organisationId, string $taskId): bool
    {
        $deleted = $this->db->delete(
            'DELETE FROM tasks WHERE id = ? AND organisation_id = ?',
            [$taskId, $organisationId],
        );

        return $deleted > 0;
    }

    /** @return array<string, string|bool|null> */
    private static function columns(TaskRecord $task): array
    {
        return [
            'id' => $task->id,
            'organisation_id' => $task->organisationId,
            'title' => $task->title,
            'completed' => $task->completed,
            'attachment_file_id' => $task->attachmentFileId,
            'attachment_filename' => $task->attachmentFilename,
            'created_by' => $task->createdBy,
            'created_at' => $task->createdAt,
            'updated_at' => $task->updatedAt,
        ];
    }

    private static function hydrate(object $row): TaskRecord
    {
        return new TaskRecord(
            id: (string) $row->id,
            organisationId: (string) $row->organisation_id,
            title: (string) $row->title,
            completed: filter_var($row->completed, FILTER_VALIDATE_BOOLEAN),
            createdBy: (string) $row->created_by,
            createdAt: self::normalizeTimestamp((string) $row->created_at),
            updatedAt: self::normalizeTimestamp((string) $row->updated_at),
            attachmentFileId: $row->attachment_file_id !== null ? (string) $row->attachment_file_id : null,
            attachmentFilename: $row->attachment_filename !== null ? (string) $row->attachment_filename : null,
        );
    }

    private static function normalizeTimestamp(string $raw): string
    {
        return (new \DateTimeImmutable($raw))
            ->setTimezone(new \DateTimeZone('UTC'))
            ->format('Y-m-d\TH:i:s\Z');
    }
}

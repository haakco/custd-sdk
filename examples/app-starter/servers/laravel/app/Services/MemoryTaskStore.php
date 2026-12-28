<?php

declare(strict_types=1);

namespace App\Services;

/**
 * In-memory TaskStore for fast offline unit and HTTP feature tests.
 */
final class MemoryTaskStore implements TaskStore
{
    /** @var array<string, TaskRecord> */
    private array $tasks = [];

    public function storageDriver(): string
    {
        return 'memory';
    }

    public function listForOrganisation(string $organisationId): array
    {
        $scoped = array_values(array_filter(
            $this->tasks,
            static fn (TaskRecord $task): bool => $task->organisationId === $organisationId,
        ));
        usort($scoped, static fn (TaskRecord $a, TaskRecord $b): int => strcmp($b->createdAt, $a->createdAt));

        return $scoped;
    }

    public function summarizeByOrganisation(): array
    {
        /** @var array<string, array{open: int, completed: int}> $byOrg */
        $byOrg = [];
        foreach ($this->tasks as $task) {
            if (!isset($byOrg[$task->organisationId])) {
                $byOrg[$task->organisationId] = ['open' => 0, 'completed' => 0];
            }
            if ($task->completed) {
                $byOrg[$task->organisationId]['completed']++;
            } else {
                $byOrg[$task->organisationId]['open']++;
            }
        }
        ksort($byOrg);
        $out = [];
        foreach ($byOrg as $orgId => $counts) {
            $out[] = new OrgDigest(
                organisationId: $orgId,
                openCount: $counts['open'],
                completedCount: $counts['completed'],
                totalCount: $counts['open'] + $counts['completed'],
            );
        }

        return $out;
    }

    public function get(string $organisationId, string $taskId): ?TaskRecord
    {
        $task = $this->tasks[$taskId] ?? null;

        return ($task !== null && $task->organisationId === $organisationId) ? $task : null;
    }

    public function create(TaskRecord $task): TaskRecord
    {
        $this->tasks[$task->id] = $task;

        return $task;
    }

    public function createMissing(array $tasks): void
    {
        foreach ($tasks as $task) {
            $this->tasks[$task->id] ??= $task;
        }
    }

    public function deleteByIdPrefix(string $organisationId, string $idPrefix): void
    {
        $this->tasks = array_filter(
            $this->tasks,
            static fn (TaskRecord $task): bool => $task->organisationId !== $organisationId
                || !str_starts_with($task->id, $idPrefix),
        );
    }

    public function toggleComplete(string $organisationId, string $taskId, string $updatedAt): ?TaskRecord
    {
        $existing = $this->get($organisationId, $taskId);
        if ($existing === null) {
            return null;
        }

        $updated = new TaskRecord(
            id: $existing->id,
            organisationId: $existing->organisationId,
            title: $existing->title,
            completed: !$existing->completed,
            createdBy: $existing->createdBy,
            createdAt: $existing->createdAt,
            updatedAt: $updatedAt,
            attachmentFileId: $existing->attachmentFileId,
            attachmentFilename: $existing->attachmentFilename,
        );
        $this->tasks[$taskId] = $updated;

        return $updated;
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

        $updated = new TaskRecord(
            id: $existing->id,
            organisationId: $existing->organisationId,
            title: $title ?? $existing->title,
            completed: $completed ?? $existing->completed,
            createdBy: $existing->createdBy,
            createdAt: $existing->createdAt,
            updatedAt: $updatedAt,
            attachmentFileId: $existing->attachmentFileId,
            attachmentFilename: $existing->attachmentFilename,
        );
        $this->tasks[$taskId] = $updated;

        return $updated;
    }

    public function setAttachment(
        string $organisationId,
        string $taskId,
        string $fileId,
        string $filename,
        string $updatedAt,
    ): ?TaskRecord {
        $existing = $this->get($organisationId, $taskId);
        if ($existing === null) {
            return null;
        }

        $updated = new TaskRecord(
            id: $existing->id,
            organisationId: $existing->organisationId,
            title: $existing->title,
            completed: $existing->completed,
            createdBy: $existing->createdBy,
            createdAt: $existing->createdAt,
            updatedAt: $updatedAt,
            attachmentFileId: $fileId,
            attachmentFilename: $filename,
        );
        $this->tasks[$taskId] = $updated;

        return $updated;
    }

    public function delete(string $organisationId, string $taskId): bool
    {
        if ($this->get($organisationId, $taskId) === null) {
            return false;
        }
        unset($this->tasks[$taskId]);

        return true;
    }
}

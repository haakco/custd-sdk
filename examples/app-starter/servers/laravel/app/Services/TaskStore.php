<?php

declare(strict_types=1);

namespace App\Services;

/**
 * Persistence contract for organisation-scoped tasks.
 */
interface TaskStore
{
    public function storageDriver(): string;

    /** @return list<TaskRecord> */
    public function listForOrganisation(string $organisationId): array;

    public function get(string $organisationId, string $taskId): ?TaskRecord;

    public function create(TaskRecord $task): TaskRecord;

    public function toggleComplete(string $organisationId, string $taskId, string $updatedAt): ?TaskRecord;

    public function update(
        string $organisationId,
        string $taskId,
        ?string $title,
        ?bool $completed,
        string $updatedAt,
    ): ?TaskRecord;

    public function setAttachment(
        string $organisationId,
        string $taskId,
        string $fileId,
        string $filename,
        string $updatedAt,
    ): ?TaskRecord;

    public function delete(string $organisationId, string $taskId): bool;
}

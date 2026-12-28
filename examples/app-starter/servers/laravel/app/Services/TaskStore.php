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

    /** @return list<OrgDigest> */
    public function summarizeByOrganisation(): array;

    public function get(string $organisationId, string $taskId): ?TaskRecord;

    public function create(TaskRecord $task): TaskRecord;

    /**
     * Stores the tasks whose ID is not stored yet, so a repeated import changes nothing.
     *
     * @param list<TaskRecord> $tasks
     */
    public function createMissing(array $tasks): void;

    /** Deletes the organisation's tasks whose ID starts with the prefix. */
    public function deleteByIdPrefix(string $organisationId, string $idPrefix): void;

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

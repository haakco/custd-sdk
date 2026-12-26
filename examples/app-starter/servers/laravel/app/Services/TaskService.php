<?php

declare(strict_types=1);

namespace App\Services;

use HaakCo\Custd\App\AppUserImportedRow;
use HaakCo\Custd\AppNotifications\NotifyRequest;
use HaakCo\Custd\AppNotifications\NotifyResult;
use HaakCo\Custd\Auth\ApplicationPrincipal;
use HaakCo\Custd\CustdClient;
use HaakCo\Custd\Files\CreateDownloadGrantRequest;
use HaakCo\Custd\Files\UploadFileOptions;

/**
 * Domain service for organisation-scoped tasks, Custd Files attachments, and Custd Notifications.
 */
final class TaskService
{
    public function __construct(
        private readonly CustdClient $custd,
        private readonly TaskStore $store,
    ) {
    }

    public function storageDriver(): string
    {
        return $this->store->storageDriver();
    }

    public function verifyBearer(?string $authorizationHeader): ApplicationPrincipal
    {
        $header = is_string($authorizationHeader) ? trim($authorizationHeader) : '';
        $token = str_starts_with($header, 'Bearer ') ? trim(substr($header, 7)) : '';
        if ($token === '') {
            throw TaskException::unauthorized();
        }

        try {
            return $this->custd->app()->verifier()->verify($token);
        } catch (\Throwable $e) {
            throw TaskException::unauthorized($e);
        }
    }

    /** @return list<TaskRecord> */
    public function listTasks(ApplicationPrincipal $principal): array
    {
        return $this->store->listForOrganisation($principal->organisationId);
    }

    public function createTask(ApplicationPrincipal $principal, string $title): TaskRecord
    {
        $trimmed = trim($title);
        if ($trimmed === '') {
            throw TaskException::badRequest('title_required');
        }

        $now = gmdate('Y-m-d\TH:i:s\Z');
        $task = new TaskRecord(
            id: 'task-' . bin2hex(random_bytes(8)),
            organisationId: $principal->organisationId,
            title: $trimmed,
            completed: false,
            createdBy: $principal->subject,
            createdAt: $now,
            updatedAt: $now,
        );

        return $this->store->create($task);
    }

    /**
     * Stores one task per imported row. The ID comes from the import and row number, so each row becomes at most one
     * task however often the import is handed over.
     *
     * @param list<AppUserImportedRow> $rows
     */
    public function createImportedTasks(ApplicationPrincipal $principal, string $importId, array $rows): void
    {
        $now = gmdate('Y-m-d\TH:i:s\Z');
        $this->store->createMissing(array_map(static fn (AppUserImportedRow $row): TaskRecord => new TaskRecord(
            id: self::importedTaskPrefix($importId) . $row->rowNumber,
            organisationId: $principal->organisationId,
            title: is_string($row->values['title'] ?? null) ? trim($row->values['title']) : '',
            completed: false,
            createdBy: $principal->subject,
            createdAt: $now,
            updatedAt: $now,
        ), $rows));
    }

    public function deleteImportedTasks(ApplicationPrincipal $principal, string $importId): void
    {
        $this->store->deleteByIdPrefix($principal->organisationId, self::importedTaskPrefix($importId));
    }

    private static function importedTaskPrefix(string $importId): string
    {
        return "task-import-{$importId}-";
    }

    public function toggleComplete(ApplicationPrincipal $principal, string $taskId): TaskRecord
    {
        $updated = $this->store->toggleComplete($principal->organisationId, $taskId, gmdate('Y-m-d\TH:i:s\Z'));
        if ($updated === null) {
            throw TaskException::notFound();
        }

        return $updated;
    }

    public function updateTask(
        ApplicationPrincipal $principal,
        string $taskId,
        ?string $title,
        ?bool $completed,
    ): TaskRecord {
        $nextTitle = $title !== null ? trim($title) : null;
        if ($nextTitle === '') {
            throw TaskException::badRequest('title_required');
        }

        $updated = $this->store->update(
            $principal->organisationId,
            $taskId,
            $nextTitle,
            $completed,
            gmdate('Y-m-d\TH:i:s\Z'),
        );
        if ($updated === null) {
            throw TaskException::notFound();
        }

        return $updated;
    }

    public function deleteTask(ApplicationPrincipal $principal, string $taskId): void
    {
        if (!$this->isAdmin($principal)) {
            throw TaskException::forbidden();
        }
        if (!$this->store->delete($principal->organisationId, $taskId)) {
            throw TaskException::notFound();
        }
    }

    public function attachFile(
        ApplicationPrincipal $principal,
        string $taskId,
        string $filename,
        string $contentType,
        string $bytes,
    ): TaskRecord {
        $this->requireTask($principal, $taskId);
        $uploaded = $this->custd->app()->files()->uploadFile(
            $principal->organisationId,
            $bytes,
            new UploadFileOptions(
                profile: 'document',
                filename: $filename !== '' ? $filename : 'attachment.bin',
                declaredContentType: $contentType !== '' ? $contentType : 'application/octet-stream',
            ),
        );

        $updated = $this->store->setAttachment(
            $principal->organisationId,
            $taskId,
            $uploaded->fileId,
            $uploaded->originalFilename,
            gmdate('Y-m-d\TH:i:s\Z'),
        );
        if ($updated === null) {
            throw TaskException::notFound();
        }

        return $updated;
    }

    public function downloadUrl(ApplicationPrincipal $principal, string $taskId): string
    {
        $task = $this->requireTask($principal, $taskId);
        if ($task->attachmentFileId === null || $task->attachmentFileId === '') {
            throw TaskException::notFound();
        }

        return $this->custd->app()->files()->createDownloadGrant(
            $principal->organisationId,
            $task->attachmentFileId,
            new CreateDownloadGrantRequest('attachment', 300),
        )->downloadUrl;
    }

    /** Emails a task reminder through Custd. It needs no template: Custd sends the title and body. */
    public function sendTaskReminder(
        ApplicationPrincipal $principal,
        string $taskId,
        string $recipientEmail,
        bool $requireAdmin = false,
    ): NotifyResult {
        if ($requireAdmin && !$this->isAdmin($principal)) {
            throw TaskException::forbidden();
        }
        $recipient = trim($recipientEmail);
        if ($recipient === '') {
            throw TaskException::badRequest('recipient_email_required');
        }
        $task = $this->requireTask($principal, $taskId);

        $sent = $this->custd->app()->inbox->notify(new NotifyRequest(
            body: "The task \"{$task->title}\" is waiting for you.",
            eventKey: 'task.reminder',
            // The address may belong to someone without an account, so it stands in for the person.
            recipientSubject: $recipient,
            sourceKey: "task-reminder:{$task->id}:{$recipient}",
            title: "Reminder: {$task->title}",
            preferredChannels: ['email'],
            recipientEmail: $recipient,
        ));
        if ($sent->chosenChannel !== 'email') {
            throw new \RuntimeException("reminder was not sent: {$sent->status}");
        }

        return $sent;
    }

    private function isAdmin(ApplicationPrincipal $principal): bool
    {
        return $principal->role === 'administrator' || in_array('administrator', $principal->roles, true);
    }

    private function requireTask(ApplicationPrincipal $principal, string $taskId): TaskRecord
    {
        $task = $this->store->get($principal->organisationId, $taskId);
        if ($task === null) {
            throw TaskException::notFound();
        }

        return $task;
    }
}

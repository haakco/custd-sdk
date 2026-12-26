<?php

declare(strict_types=1);

namespace App\Services;

use HaakCo\Custd\AppNotifications\SendNotificationRequest;
use HaakCo\Custd\AppNotifications\SendNotificationResult;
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

    /** Sends a task reminder email via Custd in fewer than 10 lines. */
    public function sendTaskReminder(
        ApplicationPrincipal $principal,
        string $taskId,
        string $recipientEmail,
        bool $requireAdmin = false,
    ): SendNotificationResult {
        if ($requireAdmin && !$this->isAdmin($principal)) {
            throw TaskException::forbidden();
        }
        $recipient = trim($recipientEmail);
        if ($recipient === '') {
            throw TaskException::badRequest('recipient_email_required');
        }
        $task = $this->requireTask($principal, $taskId);

        return $this->custd->app()->notifications()->sendAppNotification(
            $this->custd->app()->environmentId(),
            new SendNotificationRequest(
                templateKey: 'task_reminder',
                sourceKey: "task-reminder:{$task->id}:{$recipient}",
                recipientEmail: $recipient,
                variables: ['taskTitle' => $task->title],
            ),
        );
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

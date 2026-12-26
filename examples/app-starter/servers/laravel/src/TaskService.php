<?php

declare(strict_types=1);

namespace App;

use HaakCo\Custd\AppNotifications\SendNotificationRequest;
use HaakCo\Custd\AppNotifications\SendNotificationResult;
use HaakCo\Custd\Auth\ApplicationPrincipal;
use HaakCo\Custd\CustdClient;
use HaakCo\Custd\Files\CreateDownloadGrantRequest;
use HaakCo\Custd\Files\UploadFileOptions;

/**
 * Shared task list service using CustdClient::fromEnvironment(), offline token verification,
 * organisation-scoped task storage, Custd Files, and Custd Notifications.
 */
final class TaskService
{
    /** @var array<string, array<string, mixed>> */
    private array $tasks = [];

    private int $seq = 0;

    public function __construct(private readonly CustdClient $custd)
    {
    }

    public static function fromEnvironment(): self
    {
        return new self(CustdClient::fromEnvironment());
    }

    public function verifyBearer(string $authorizationHeader): ApplicationPrincipal
    {
        $token = str_starts_with($authorizationHeader, 'Bearer ')
            ? trim(substr($authorizationHeader, 7))
            : '';

        return $this->custd->app()->verifier()->verify($token);
    }

    /** @return list<array<string, mixed>> */
    public function listTasks(ApplicationPrincipal $principal): array
    {
        $out = [];
        foreach ($this->tasks as $task) {
            if ($task['organisationId'] === $principal->organisationId) {
                $out[] = $task;
            }
        }

        return $out;
    }

    /** @return array<string, mixed> */
    public function createTask(ApplicationPrincipal $principal, string $title): array
    {
        $this->seq++;
        $id = 'task-' . $this->seq;
        $now = gmdate('Y-m-d\TH:i:s\Z');
        $this->tasks[$id] = [
            'id' => $id,
            'organisationId' => $principal->organisationId,
            'title' => trim($title),
            'completed' => false,
            'createdBy' => $principal->subject,
            'createdAt' => $now,
            'updatedAt' => $now,
        ];

        return $this->tasks[$id];
    }

    /** @return array<string, mixed> */
    public function attachFile(ApplicationPrincipal $principal, string $taskId, string $filename, string $contentType, string $bytes): array
    {
        $task = $this->requireTask($principal, $taskId);
        $uploaded = $this->custd->app()->files()->uploadFile(
            $principal->organisationId,
            $bytes,
            new UploadFileOptions(profile: 'document', filename: $filename, declaredContentType: $contentType),
        );
        $task['attachmentFileId'] = $uploaded->fileId;
        $task['attachmentFilename'] = $uploaded->originalFilename;
        $this->tasks[$taskId] = $task;

        return $task;
    }

    public function downloadUrl(ApplicationPrincipal $principal, string $taskId): string
    {
        $task = $this->requireTask($principal, $taskId);
        $fileId = (string) ($task['attachmentFileId'] ?? '');
        if ($fileId === '') {
            throw new \RuntimeException('attachment_not_found');
        }

        return $this->custd->app()->files()->createDownloadGrant(
            $principal->organisationId,
            $fileId,
            new CreateDownloadGrantRequest('attachment', 300),
        )->downloadUrl;
    }

    /** Send a task reminder email via Custd in fewer than 10 lines. */
    public function sendTaskReminder(ApplicationPrincipal $principal, string $taskId, string $recipientEmail): SendNotificationResult
    {
        if (!$this->isAdmin($principal)) {
            throw new \RuntimeException('administrator_required');
        }
        $task = $this->requireTask($principal, $taskId);

        return $this->custd->app()->notifications()->sendAppNotification(
            $this->custd->app()->environmentId(),
            new SendNotificationRequest(
                templateKey: 'task_reminder',
                sourceKey: "task-reminder:{$task['id']}:{$recipientEmail}",
                recipientEmail: $recipientEmail,
                variables: ['taskTitle' => $task['title']],
            ),
        );
    }

    private function isAdmin(ApplicationPrincipal $principal): bool
    {
        return $principal->role === 'administrator' || in_array('administrator', $principal->roles, true);
    }

    /** @return array<string, mixed> */
    private function requireTask(ApplicationPrincipal $principal, string $taskId): array
    {
        $task = $this->tasks[$taskId] ?? null;
        if ($task === null || $task['organisationId'] !== $principal->organisationId) {
            throw new \RuntimeException('task_not_found');
        }

        return $task;
    }
}

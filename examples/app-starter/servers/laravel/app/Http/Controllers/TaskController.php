<?php

declare(strict_types=1);

namespace App\Http\Controllers;

use App\Services\TaskException;
use App\Services\TaskRecord;
use App\Services\TaskService;
use HaakCo\Custd\AppNotifications\SendNotificationResult;
use HaakCo\Custd\Auth\ApplicationPrincipal;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;

final class TaskController
{
    public function __construct(private readonly TaskService $tasks)
    {
    }

    public function healthz(): JsonResponse
    {
        return new JsonResponse([
            'ok' => true,
            'storage' => $this->tasks->storageDriver(),
        ]);
    }

    public function me(Request $request): JsonResponse
    {
        return $this->withPrincipal($request, static fn (ApplicationPrincipal $principal): JsonResponse => new JsonResponse([
            'subject' => $principal->subject,
            'organisationId' => $principal->organisationId,
            'environmentId' => $principal->environmentId,
            'role' => $principal->role,
            'roles' => $principal->roles,
        ]));
    }

    public function index(Request $request): JsonResponse
    {
        return $this->withPrincipal($request, function (ApplicationPrincipal $principal): JsonResponse {
            $items = array_map(
                static fn (TaskRecord $task): array => $task->toArray(),
                $this->tasks->listTasks($principal),
            );

            return new JsonResponse(['tasks' => $items]);
        });
    }

    public function store(Request $request): JsonResponse
    {
        return $this->withPrincipal($request, function (ApplicationPrincipal $principal) use ($request): JsonResponse {
            $title = is_string($request->input('title')) ? $request->input('title') : '';
            $task = $this->tasks->createTask($principal, $title);

            return new JsonResponse(['task' => $task->toArray()], 201);
        });
    }

    public function toggleComplete(Request $request, string $id): JsonResponse
    {
        return $this->withPrincipal($request, function (ApplicationPrincipal $principal) use ($id): JsonResponse {
            $task = $this->tasks->toggleComplete($principal, $id);

            return new JsonResponse(['task' => $task->toArray()]);
        });
    }

    public function update(Request $request, string $id): JsonResponse
    {
        return $this->withPrincipal($request, function (ApplicationPrincipal $principal) use ($request, $id): JsonResponse {
            $payload = $request->json()->all();
            $title = array_key_exists('title', $payload) && is_string($payload['title']) ? $payload['title'] : null;
            $completed = array_key_exists('completed', $payload) && is_bool($payload['completed'])
                ? $payload['completed']
                : null;
            $task = $this->tasks->updateTask($principal, $id, $title, $completed);

            return new JsonResponse(['task' => $task->toArray()]);
        });
    }

    public function destroy(Request $request, string $id): JsonResponse|Response
    {
        return $this->withPrincipal($request, function (ApplicationPrincipal $principal) use ($id): Response {
            $this->tasks->deleteTask($principal, $id);

            return new Response('', 204);
        });
    }

    public function uploadAttachment(Request $request, string $id): JsonResponse
    {
        return $this->withPrincipal($request, function (ApplicationPrincipal $principal) use ($request, $id): JsonResponse {
            [$filename, $contentType, $bytes] = $this->parseAttachment($request);
            $task = $this->tasks->attachFile($principal, $id, $filename, $contentType, $bytes);

            return new JsonResponse(['task' => $task->toArray()]);
        });
    }

    public function downloadAttachment(Request $request, string $id): JsonResponse
    {
        return $this->withPrincipal($request, function (ApplicationPrincipal $principal) use ($id): JsonResponse {
            return new JsonResponse(['downloadUrl' => $this->tasks->downloadUrl($principal, $id)]);
        });
    }

    public function remind(Request $request, string $id): JsonResponse
    {
        return $this->withPrincipal($request, function (ApplicationPrincipal $principal) use ($request, $id): JsonResponse {
            $recipient = is_string($request->input('recipientEmail')) ? $request->input('recipientEmail') : '';
            $sent = $this->tasks->sendTaskReminder($principal, $id, $recipient, requireAdmin: false);

            return new JsonResponse(['notificationId' => self::notificationId($sent)]);
        });
    }

    public function notify(Request $request, string $id): JsonResponse
    {
        return $this->withPrincipal($request, function (ApplicationPrincipal $principal) use ($request, $id): JsonResponse {
            $recipient = is_string($request->input('recipientEmail')) ? $request->input('recipientEmail') : '';
            $sent = $this->tasks->sendTaskReminder($principal, $id, $recipient, requireAdmin: true);

            return new JsonResponse([
                'status' => $sent->state,
                'sourceKey' => $sent->sourceKey,
                'notificationId' => self::notificationId($sent),
            ], 202);
        });
    }

    /** @return array{0:string, 1:string, 2:string} */
    private function parseAttachment(Request $request): array
    {
        $uploadedFile = $request->file('file');
        if ($uploadedFile !== null && $uploadedFile->isValid()) {
            return [
                $uploadedFile->getClientOriginalName(),
                $uploadedFile->getClientMimeType() ?: 'application/octet-stream',
                (string) file_get_contents($uploadedFile->getRealPath()),
            ];
        }

        $headerCt = strtolower(trim(explode(';', (string) $request->header('Content-Type', ''))[0]));
        if ($headerCt === 'application/json') {
            $payload = $request->json()->all();
            $encoded = is_string($payload['contentBase64'] ?? null) ? trim($payload['contentBase64']) : '';
            $decoded = $encoded !== '' ? base64_decode($encoded, true) : false;
            if ($decoded === false) {
                throw TaskException::badRequest('invalid_attachment');
            }

            return [
                is_string($payload['filename'] ?? null) && trim($payload['filename']) !== ''
                    ? trim($payload['filename'])
                    : 'attachment.bin',
                is_string($payload['contentType'] ?? null) && trim($payload['contentType']) !== ''
                    ? trim($payload['contentType'])
                    : 'application/octet-stream',
                $decoded,
            ];
        }

        return [
            (string) $request->header('X-Filename', 'attachment.bin'),
            (string) $request->header('Content-Type', 'application/octet-stream'),
            $request->getContent(),
        ];
    }

    private static function notificationId(SendNotificationResult $sent): string
    {
        if ($sent->messageUuid !== '') {
            return $sent->messageUuid;
        }
        if ($sent->deliveryUuid !== '') {
            return $sent->deliveryUuid;
        }

        return $sent->sourceKey;
    }

    /**
     * @template T of JsonResponse|Response
     * @param callable(ApplicationPrincipal):T $handler
     * @return T|JsonResponse
     */
    private function withPrincipal(Request $request, callable $handler): JsonResponse|Response
    {
        try {
            $principal = $this->tasks->verifyBearer($request->header('Authorization'));

            return $handler($principal);
        } catch (TaskException $e) {
            return new JsonResponse(['error' => $e->errorCode], $e->statusCode);
        }
    }
}

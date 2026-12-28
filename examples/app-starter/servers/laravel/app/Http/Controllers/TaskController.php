<?php

declare(strict_types=1);

namespace App\Http\Controllers;

use App\Services\TaskException;
use App\Services\TaskRecord;
use App\Services\TaskService;
use HaakCo\Custd\Auth\ApplicationPrincipal;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;

final class TaskController
{
    private const int MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024;
    private const int MAX_ATTACHMENT_JSON_BYTES = 14 * 1024 * 1024;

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
            $payload = $this->decodeJsonObject($request, 'invalid_json');
            $title = null;
            if (array_key_exists('title', $payload)) {
                if (!is_string($payload['title'])) {
                    throw TaskException::badRequest('invalid_title');
                }
                $title = $payload['title'];
            }
            $completed = null;
            if (array_key_exists('completed', $payload)) {
                if (!is_bool($payload['completed'])) {
                    throw TaskException::badRequest('invalid_completed');
                }
                $completed = $payload['completed'];
            }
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

            return new JsonResponse(['notificationId' => $sent->notificationId]);
        });
    }

    public function notify(Request $request, string $id): JsonResponse
    {
        return $this->withPrincipal($request, function (ApplicationPrincipal $principal) use ($request, $id): JsonResponse {
            $recipient = is_string($request->input('recipientEmail')) ? $request->input('recipientEmail') : '';
            $sent = $this->tasks->sendTaskReminder($principal, $id, $recipient, requireAdmin: true);

            return new JsonResponse([
                'status' => $sent->status,
                'notificationId' => $sent->notificationId,
            ], 202);
        });
    }

    /** @return array<string, mixed> */
    private function decodeJsonObject(Request $request, string $errorCode): array
    {
        $raw = $request->getContent();
        if (trim($raw) === '') {
            return [];
        }
        try {
            $decoded = json_decode($raw, true, 512, JSON_THROW_ON_ERROR);
        } catch (\JsonException) {
            throw TaskException::badRequest($errorCode);
        }
        if (!is_array($decoded) || ($decoded !== [] && array_is_list($decoded))) {
            throw TaskException::badRequest($errorCode);
        }

        return $decoded;
    }

    /** @return array{0:string, 1:string, 2:string} */
    private function parseAttachment(Request $request): array
    {
        $uploadedFile = $request->file('file');
        if ($uploadedFile !== null && $uploadedFile->isValid()) {
            $size = $uploadedFile->getSize();
            if ($size !== false && $size > self::MAX_ATTACHMENT_BYTES) {
                throw TaskException::payloadTooLarge();
            }
            $bytes = (string) file_get_contents($uploadedFile->getRealPath());
            if (strlen($bytes) > self::MAX_ATTACHMENT_BYTES) {
                throw TaskException::payloadTooLarge();
            }

            return [
                $uploadedFile->getClientOriginalName(),
                $uploadedFile->getClientMimeType() ?: 'application/octet-stream',
                $bytes,
            ];
        }

        $raw = $request->getContent();
        $headerCt = strtolower(trim(explode(';', (string) $request->header('Content-Type', ''))[0]));
        if ($headerCt === 'application/json') {
            if (strlen($raw) > self::MAX_ATTACHMENT_JSON_BYTES) {
                throw TaskException::payloadTooLarge();
            }
            $payload = $this->decodeJsonObject($request, 'invalid_attachment');
            if (array_key_exists('filename', $payload) && $payload['filename'] !== null && !is_string($payload['filename'])) {
                throw TaskException::badRequest('invalid_attachment');
            }
            if (array_key_exists('contentType', $payload) && $payload['contentType'] !== null && !is_string($payload['contentType'])) {
                throw TaskException::badRequest('invalid_attachment');
            }
            $encoded = is_string($payload['contentBase64'] ?? null) ? trim($payload['contentBase64']) : '';
            $decoded = $encoded !== '' ? base64_decode($encoded, true) : false;
            if ($decoded === false) {
                throw TaskException::badRequest('invalid_attachment');
            }
            if (strlen($decoded) > self::MAX_ATTACHMENT_BYTES) {
                throw TaskException::payloadTooLarge();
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

        $declaredLength = $request->header('Content-Length');
        if (is_string($declaredLength) && ctype_digit(trim($declaredLength)) && (int) trim($declaredLength) > self::MAX_ATTACHMENT_BYTES) {
            throw TaskException::payloadTooLarge();
        }
        if (strlen($raw) > self::MAX_ATTACHMENT_BYTES) {
            throw TaskException::payloadTooLarge();
        }

        return [
            (string) $request->header('X-Filename', 'attachment.bin'),
            (string) $request->header('Content-Type', 'application/octet-stream'),
            $raw,
        ];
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

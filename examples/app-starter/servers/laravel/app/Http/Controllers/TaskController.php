<?php

declare(strict_types=1);

namespace App\Http\Controllers;

use App\Custd\Email;
use App\Models\Task;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

final class TaskController
{
    /** @return array<string, mixed> */
    public function me(Request $request): array
    {
        $person = $request->user();

        return [
            'subject' => $person->subject,
            'organisationId' => $person->organisationId,
            'role' => $person->role,
            'roles' => $person->roles,
        ];
    }

    /** @return array<string, mixed> */
    public function index(Request $request): array
    {
        return ['tasks' => Task::of($request->user())->orderByDesc('created_at')->get()];
    }

    public function store(Request $request): JsonResponse
    {
        $title = self::changes($request)['title'] ?? abort(400, 'title_required');
        $task = Task::create([
            'id' => 'task-' . Str::uuid(),
            'organisation_id' => $request->user()->organisationId,
            'title' => $title,
            'completed' => false,
            'created_by' => $request->user()->subject,
        ]);

        return new JsonResponse(['task' => $task], 201);
    }

    /** @return array<string, mixed> */
    public function update(Request $request, string $id): array
    {
        return self::change($request, $id, self::changes($request));
    }

    /** @return array<string, mixed> */
    public function toggleComplete(Request $request, string $id): array
    {
        return self::change($request, $id, ['completed' => DB::raw('NOT completed')]);
    }

    public function destroy(Request $request, string $id): Response
    {
        abort_if(Task::of($request->user())->whereKey($id)->delete() === 0, 404);

        return new Response(status: 204);
    }

    /** Emails a reminder. It is for administrators: the email goes to any address they type. */
    public function notify(Request $request, string $id, Email $email): JsonResponse
    {
        $task = Task::of($request->user())->findOrFail($id);
        $recipient = Body::json($request)['recipientEmail'] ?? null;
        abort_unless(is_string($recipient) && trim($recipient) !== '', 400, 'recipient_email_required');
        // Leaves room for "Reminder: " in the 255 bytes Custd allows for a title, and never splits a character.
        $title = mb_strcut($task->title, 0, 245);
        $sent = $email->send(
            sourceKey: "task-reminder:{$task->id}:" . Str::uuid(),
            eventKey: 'task.reminder',
            recipient: trim($recipient),
            title: "Reminder: {$title}",
            body: "The task \"{$title}\" is waiting for you.",
        );

        return new JsonResponse(['status' => $sent->status, 'notificationId' => $sent->notificationId], 202);
    }

    /**
     * Writes only the given columns, so two people changing different things both keep their change.
     *
     * @param array<string, mixed> $columns
     * @return array<string, mixed>
     */
    private static function change(Request $request, string $id, array $columns): array
    {
        Task::of($request->user())->whereKey($id)->update($columns);

        return ['task' => Task::of($request->user())->findOrFail($id)];
    }

    /**
     * Reads {"title", "completed"}; both may be left out.
     *
     * @return array{title?: string, completed?: bool}
     */
    private static function changes(Request $request): array
    {
        $changes = array_intersect_key(Body::json($request), ['title' => 1, 'completed' => 1]);
        if (array_key_exists('title', $changes)) {
            $title = $changes['title'];
            abort_unless(is_string($title) && !str_contains($title, "\0"), 400, 'invalid_title');
            $changes['title'] = trim($title);
            abort_if($changes['title'] === '', 400, 'title_required');
        }
        if (array_key_exists('completed', $changes)) {
            abort_unless(is_bool($changes['completed']), 400, 'invalid_completed');
        }

        return $changes;
    }
}

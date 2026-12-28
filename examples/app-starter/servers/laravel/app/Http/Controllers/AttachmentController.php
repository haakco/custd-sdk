<?php

declare(strict_types=1);

namespace App\Http\Controllers;

use App\Custd\CustdFailure;
use App\Models\Task;
use HaakCo\Custd\CustdClient;
use HaakCo\Custd\Files\CreateDownloadGrantRequest;
use HaakCo\Custd\Files\UploadFileOptions;
use Illuminate\Http\Request;

final class AttachmentController
{
    private const int MAX_BYTES = 10 * 1024 * 1024;

    public function __construct(private readonly CustdClient $custd)
    {
    }

    /**
     * Stores the request body, whatever its type, as the task's one attachment.
     *
     * @return array<string, Task>
     */
    public function store(Request $request, string $id): array
    {
        $task = Task::of($request->user())->findOrFail($id);
        $filename = self::filename($request);
        $content = Body::raw($request, self::MAX_BYTES);
        abort_if($content === '', 400, 'invalid_attachment');
        $stored = CustdFailure::guard('upload_failed', fn () => $this->custd->app()->files()->uploadFile(
            $task->organisation_id,
            $content,
            new UploadFileOptions(
                profile: 'document',
                filename: $filename,
                declaredContentType: $request->header('Content-Type') ?: 'application/octet-stream',
            ),
        ));
        $task->update(['attachment_file_id' => $stored->fileId, 'attachment_filename' => $stored->originalFilename]);

        return ['task' => $task->refresh()];
    }

    /**
     * Gives the browser a short-lived link, so downloads never pass through this server.
     *
     * @return array<string, string>
     */
    public function show(Request $request, string $id): array
    {
        $task = Task::of($request->user())->findOrFail($id);
        abort_if($task->attachment_file_id === null, 404);
        $grant = CustdFailure::guard('grant_failed', fn () => $this->custd->app()->files()->createDownloadGrant(
            $task->organisation_id,
            $task->attachment_file_id,
            new CreateDownloadGrantRequest('attachment', 300),
        ));

        return ['downloadUrl' => $grant->downloadUrl];
    }

    /** Decodes X-Filename. The web app percent-encodes it, because a header cannot carry every letter. */
    private static function filename(Request $request): string
    {
        $name = trim(rawurldecode($request->header('X-Filename', '')), ' ');
        // With /u, preg_match() is false for text that is not UTF-8.
        abort_if(preg_match('/\p{Cc}/u', $name) !== 0, 400, 'invalid_filename');

        return $name !== '' ? $name : 'attachment.bin';
    }
}

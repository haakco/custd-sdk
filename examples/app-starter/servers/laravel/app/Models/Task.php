<?php

declare(strict_types=1);

namespace App\Models;

use HaakCo\Custd\Auth\ApplicationPrincipal;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Carbon;

/**
 * One task of one organisation. Always start from {@see Task::of()}, so one organisation never sees another's tasks.
 *
 * @property string $id
 * @property string $organisation_id
 * @property string $title
 * @property bool $completed
 * @property ?string $attachment_file_id
 * @property ?string $attachment_filename
 * @property string $created_by
 * @property Carbon $created_at
 * @property Carbon $updated_at
 */
final class Task extends Model
{
    public $incrementing = false;

    protected $keyType = 'string';

    protected $guarded = [];

    protected $casts = ['completed' => 'boolean'];

    // Laravel's own format drops the fraction of a second, and tasks are listed in the order they were made.
    protected $dateFormat = 'Y-m-d H:i:s.uP';

    /** @return Builder<self> */
    public static function of(ApplicationPrincipal $person): Builder
    {
        return self::query()->where('organisation_id', $person->organisationId);
    }

    /**
     * Starts the ID of every task from one import. The row number completes it, so each row becomes at most one task
     * however often the import is handed over.
     */
    public static function importPrefix(string $importId): string
    {
        return "task-import-{$importId}-";
    }

    /** @return array<string, string|bool> The names the web app reads. */
    public function toArray(): array
    {
        return array_filter([
            'id' => $this->id,
            'organisationId' => $this->organisation_id,
            'title' => $this->title,
            'completed' => $this->completed,
            'attachmentFileId' => $this->attachment_file_id,
            'attachmentFilename' => $this->attachment_filename,
            'createdBy' => $this->created_by,
            'createdAt' => $this->created_at->toISOString(),
            'updatedAt' => $this->updated_at->toISOString(),
        ], static fn (string|bool|null $value): bool => $value !== null);
    }
}

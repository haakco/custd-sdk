<?php

declare(strict_types=1);

namespace App\Console\Commands;

use App\Custd\Email;
use App\Models\Task;
use Illuminate\Console\Command;
use Illuminate\Support\Str;

final class DailyDigestCommand extends Command
{
    protected $signature = 'app:daily-digest';

    protected $description = "Count every organisation's tasks, and email the totals to DIGEST_RECIPIENT_EMAIL.";

    public function handle(): int
    {
        $organisations = Task::query()
            ->toBase()
            ->selectRaw('organisation_id, COUNT(*) AS total, COUNT(CASE WHEN completed THEN 1 END) AS completed')
            ->groupBy('organisation_id')
            ->orderBy('organisation_id')
            ->get()
            ->map(static fn (object $row): array => [
                'organisationId' => $row->organisation_id,
                'openCount' => $row->total - $row->completed,
                'completedCount' => $row->completed,
                'totalCount' => $row->total,
            ]);
        $open = $organisations->sum('openCount');
        $completed = $organisations->sum('completedCount');
        $total = $open + $completed;

        $recipient = (string) config('digest.recipient');
        if ($recipient !== '') {
            app(Email::class)->send(
                sourceKey: 'daily-digest:' . Str::uuid(),
                eventKey: 'task.daily_digest',
                recipient: $recipient,
                title: "Daily task digest: {$open} open tasks",
                body: "Daily digest across {$organisations->count()} organisations: "
                    . "{$open} open, {$completed} completed ({$total} total).",
            );
        }

        $this->line(json_encode([
            'event' => 'daily_digest',
            'storage' => 'postgres',
            'organisations' => $organisations,
            'totalTasks' => $total,
            'openTasks' => $open,
            'completedTasks' => $completed,
            'notified' => $recipient !== '' ? 1 : 0,
            'generatedAt' => now()->toISOString(),
        ], JSON_THROW_ON_ERROR));

        return self::SUCCESS;
    }
}

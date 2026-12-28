<?php

declare(strict_types=1);

namespace App\Custd;

use App\Models\Task;
use HaakCo\Custd\App\AppUserImportedRow;
use HaakCo\Custd\Auth\ApplicationPrincipal;

/** Turns the rows of a CSV import into tasks. */
final class TaskImports
{
    /** @param list<AppUserImportedRow> $rows */
    public function create(ApplicationPrincipal $person, string $importId, array $rows): void
    {
        self::reportFailure(static function () use ($person, $importId, $rows): void {
            $now = (new Task())->freshTimestampString();
            Task::query()->insertOrIgnore(array_map(static fn (AppUserImportedRow $row): array => [
                'id' => Task::importPrefix($importId) . $row->rowNumber,
                'organisation_id' => $person->organisationId,
                'title' => trim((string) ($row->values['title'] ?? '')),
                'completed' => false,
                'created_by' => $person->subject,
                'created_at' => $now,
                'updated_at' => $now,
            ], $rows));
        });
    }

    public function delete(ApplicationPrincipal $person, string $importId): void
    {
        $prefix = Task::importPrefix($importId);
        self::reportFailure(static fn () => Task::of($person)
            ->whereRaw('substr(id, 1, ?) = ?', [strlen($prefix), $prefix])
            ->delete());
    }

    /** Keeps the reason: the gateway tells the browser only that the import did not finish. */
    private static function reportFailure(\Closure $change): void
    {
        try {
            $change();
        } catch (\Throwable $error) {
            report($error);
            throw $error;
        }
    }
}

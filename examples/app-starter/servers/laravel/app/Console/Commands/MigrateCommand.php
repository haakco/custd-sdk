<?php

declare(strict_types=1);

namespace App\Console\Commands;

use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;

final class MigrateCommand extends Command
{
    // Any number works, as long as every release of this app uses the same one.
    private const int LOCK = 7226321;

    protected $signature = 'app:migrate';

    protected $description = 'Bring the database up to date. A second release waits for the first to finish.';

    public function handle(): int
    {
        // PostgreSQL gives the lock back when this command's connection closes, however it ends.
        // The browser tests use SQLite, which has no such lock and no second release.
        if (DB::getDriverName() === 'pgsql') {
            DB::select('SELECT pg_advisory_lock(?)', [self::LOCK]);
        }

        return $this->call('migrate', ['--force' => true]);
    }
}

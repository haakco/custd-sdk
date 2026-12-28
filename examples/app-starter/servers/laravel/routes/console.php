<?php

declare(strict_types=1);

use App\Console\Commands\DailyDigestCommand;
use Illuminate\Support\Facades\Schedule;

// Custd's schedule cadence controls when `php artisan schedule:run` is invoked,
// so marking this due every minute ensures both scheduled runs and manual
// `custdctl apps dev --run-schedule daily_digest` invocations execute the digest.
Schedule::command(DailyDigestCommand::class)->everyMinute();

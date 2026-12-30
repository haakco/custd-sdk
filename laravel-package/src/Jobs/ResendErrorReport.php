<?php

declare(strict_types=1);

namespace HaakCo\LaravelCustd\Jobs;

use HaakCo\Custd\ErrorTracking\Resend;
use HaakCo\LaravelCustd\ErrorReporter;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;

/** Sends an error report again that Custd could not take. It never fails: a report that is given up is lost. */
final class ResendErrorReport implements ShouldQueue
{
    use Dispatchable;
    use InteractsWithQueue;
    use Queueable;

    public int $tries = 1;

    public function __construct(private readonly Resend $resend)
    {
        $this->delay = $resend->delaySeconds;
    }

    public function handle(ErrorReporter $reporter): void
    {
        $reporter->resend($this->resend);
    }
}

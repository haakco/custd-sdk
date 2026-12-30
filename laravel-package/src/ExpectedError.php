<?php

declare(strict_types=1);

namespace HaakCo\LaravelCustd;

use Illuminate\Contracts\Debug\ExceptionHandler;
use Illuminate\Contracts\Debug\ShouldntReport;
use Illuminate\Foundation\Exceptions\Handler;

/** Tells an exception that the application chose never to report, such as "not ready yet", from one that went wrong. */
final class ExpectedError
{
    /**
     * Reads the handler's lists. Its shouldReport() also says no to a real error that is over a report limit or was
     * reported before, and each call uses up some of that limit.
     */
    public static function matches(\Throwable $error): bool
    {
        if ($error instanceof ShouldntReport) {
            return true;
        }
        $handler = app(ExceptionHandler::class);
        if (!$handler instanceof Handler) {
            return false;
        }

        return (function () use ($error): bool {
            foreach ([...$this->dontReport, ...$this->internalDontReport] as $type) {
                if ($error instanceof $type) {
                    return true;
                }
            }
            // Laravel 11 did not have these from the start.
            foreach ($this->dontReportCallbacks ?? [] as $isIgnored) {
                if ($isIgnored($error) === true) {
                    return true;
                }
            }

            return false;
        })->call($handler);
    }
}

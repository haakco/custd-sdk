<?php

declare(strict_types=1);

use App\Http\Middleware\AdministratorsOnly;
use App\Http\Middleware\ValidatePostSize;
use Illuminate\Database\QueryException;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Middleware\ValidatePostSize as ValidateEveryPostSize;
use Illuminate\Support\Facades\Log;
use Symfony\Component\HttpKernel\Exception\HttpExceptionInterface;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(api: __DIR__ . '/../routes/api.php', apiPrefix: '')
    ->withMiddleware(function (Middleware $middleware): void {
        $middleware->replace(ValidateEveryPostSize::class, ValidatePostSize::class);
        $middleware->alias(['administrator' => AdministratorsOnly::class]);
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        // Laravel's own report of a failed query repeats the values in it, and those are people's data.
        $exceptions->report(function (Throwable $error): void {
            $cause = $error instanceof QueryException ? $error->getPrevious() ?? $error : $error;
            $where = app()->runningInConsole() ? 'console' : request()->method() . ' ' . request()->getPathInfo();
            Log::error("{$where}: {$cause->getMessage()}");
        })->stop();

        // abort(400, 'invalid_json') answers {"error": "invalid_json"}.
        $exceptions->render(function (Throwable $error): JsonResponse {
            $status = $error instanceof HttpExceptionInterface ? $error->getStatusCode() : 500;
            $code = match ($status) {
                404 => 'not_found',
                413 => 'payload_too_large',
                500 => 'internal_error',
                default => $error->getMessage(),
            };

            return new JsonResponse(['error' => $code], $status);
        });
    })
    ->create();

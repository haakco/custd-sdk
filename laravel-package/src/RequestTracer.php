<?php

declare(strict_types=1);

namespace HaakCo\LaravelCustd;

use HaakCo\Custd\Tracing\Client;
use HaakCo\Custd\Tracing\Delivery;
use HaakCo\Custd\Tracing\HealthPath;
use HaakCo\Custd\Tracing\Outcome;
use HaakCo\Custd\Tracing\Trace;
use HaakCo\Custd\Tracing\TraceIds;
use Illuminate\Contracts\Queue\Job;
use Illuminate\Database\Events\QueryExecuted;
use Illuminate\Http\Request;
use Illuminate\Queue\Jobs\SyncJob;
use Illuminate\Routing\Route;
use Symfony\Component\HttpFoundation\Response;

/**
 * Follows the one request or queued job that this process runs. It lives as long as the process, so that the limit on
 * kept traces holds on a long-lived worker, and forgets each trace when it ends. A failure here never reaches the
 * application.
 */
final class RequestTracer
{
    /** OpenTelemetry's names for Laravel's database drivers. */
    private const DB_SYSTEMS = ["pgsql" => "postgresql", "sqlsrv" => "microsoft.sql_server"];

    private ?Trace $current = null;

    private ?Job $job = null;

    /** The exception that the running job gave to fail(). */
    private ?\Throwable $jobFailure = null;

    private ?Delivery $delivery = null;

    /** @var \WeakMap<\Throwable, TraceIds> A queue worker reports a job's exception after the job has ended. */
    private \WeakMap $jobErrors;

    public function __construct(private readonly Client $client)
    {
        $this->jobErrors = new \WeakMap();
    }

    public function startRequest(Request $request): void
    {
        $this->quietly(function () use ($request): void {
            $this->job = null;
            $this->current = null;
            $this->delivery = null;
            if (!HealthPath::matches("/" . ltrim($request->path(), "/"))) {
                $this->current = $this->client->start($request->headers->get("traceparent"));
            }
        });
    }

    /** @param Response|\Throwable $result The response, or an exception that nothing turned into one. */
    public function finishRequest(Request $request, Response|\Throwable $result): void
    {
        $this->quietly(function () use ($request, $result): void {
            // Laravel keeps the exception that it rendered on the response.
            $error = $result instanceof \Throwable ? $result : ($result->exception ?? null);
            $this->finish(Outcome::request(
                $request->getMethod(),
                $this->routeTemplate($request),
                $result instanceof Response ? $result->getStatusCode() : Response::HTTP_INTERNAL_SERVER_ERROR,
                $error instanceof \Throwable ? Outcome::errorTypeOf($error) : null,
            ));
        });
    }

    /** A job that runs inside a request or another job is a part of that one. */
    public function startJob(Job $job): void
    {
        $this->quietly(function () use ($job): void {
            // A worker's next job also replaces one that ended without telling Laravel.
            if ($this->current === null || ($this->job !== null && !$job instanceof SyncJob)) {
                $this->current = $this->client->start();
                $this->job = $job;
                $this->jobFailure = null;
            }
        });
    }

    /** Laravel says this before it says that the job ended. */
    public function failJob(Job $job, \Throwable $error): void
    {
        if ($this->job === $job) {
            $this->jobFailure = $error;
        }
    }

    /** @param ?\Throwable $error What the job threw. It is no failure when the application never reports it. */
    public function finishJob(Job $job, ?\Throwable $error = null): void
    {
        $this->quietly(function () use ($job, $error): void {
            if ($this->job !== $job || $this->current === null) {
                return;
            }
            $ids = $this->current->ids;
            $failure = $error ?? $this->jobFailure;
            $hasFailed = $error !== null ? !ExpectedError::matches($error) : $job->hasFailed();
            $this->finish(Outcome::job(
                $this->jobClass($job),
                $hasFailed,
                $hasFailed && $failure !== null ? Outcome::errorTypeOf($failure) : null,
            ));
            if ($error !== null && $this->delivery !== null) {
                $this->jobErrors[$error] = $ids;
            }
            $this->send();
        });
    }

    public function recordQuery(QueryExecuted $query): void
    {
        $this->quietly(function () use ($query): void {
            if ($this->current !== null) {
                $driver = $query->connection->getDriverName();
                $this->client->recordQuery($this->current, self::DB_SYSTEMS[$driver] ?? $driver, $query->sql, (float) $query->time);
            }
        });
    }

    /** Keeps the trace that $error happened in, and returns its place there. Null when there is no trace or no room for it. */
    public function reportError(\Throwable $error): ?TraceIds
    {
        $ids = null;
        $this->quietly(function () use ($error, &$ids): void {
            $ids = $this->jobErrors[$error] ?? ($this->current !== null ? $this->client->reportError($this->current) : null);
        });

        return $ids;
    }

    /** Sends the trace that ended last. Call it after the response is out. */
    public function send(): void
    {
        $this->quietly(function (): void {
            $delivery = $this->delivery;
            $this->delivery = null;
            if ($delivery !== null) {
                $this->client->send($delivery);
            }
        });
    }

    private function finish(Outcome $outcome): void
    {
        $trace = $this->current;
        $this->current = null;
        $this->job = null;
        $this->jobFailure = null;
        $this->delivery = $trace !== null ? $this->client->finish($trace, $outcome) : null;
    }

    /** Custd cuts a route at a question mark, so an optional parameter is written as a required one. */
    private function routeTemplate(Request $request): ?string
    {
        $route = $request->route();

        return $route instanceof Route ? "/" . ltrim(str_replace("?}", "}", $route->uri()), "/") : null;
    }

    /** A job may choose its display name, and put a customer's data in it. It is used only when it is a class. */
    private function jobClass(Job $job): string
    {
        $payload = $job->payload();
        $displayName = (string) ($payload["displayName"] ?? "");

        return class_exists($displayName)
            ? $displayName
            : (string) ($payload["data"]["commandName"] ?? explode("@", (string) ($payload["job"] ?? "job"))[0]);
    }

    private function quietly(\Closure $step): void
    {
        try {
            $step();
        } catch (\Throwable) {
            // A lost trace is acceptable. A request that fails because of tracing is not.
        }
    }
}

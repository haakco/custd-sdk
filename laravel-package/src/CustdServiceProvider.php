<?php

declare(strict_types=1);

namespace HaakCo\LaravelCustd;

use HaakCo\Custd\App\Client as AppClient;
use HaakCo\Custd\Auth\ApplicationTokenVerifier;
use HaakCo\Custd\Auth\ApplicationTokenVerifierConfig;
use HaakCo\Custd\CustdClient;
use HaakCo\Custd\ErrorTracking\Resend;
use HaakCo\Custd\FileQueueStore;
use HaakCo\Custd\QueueStore;
use HaakCo\Custd\Tracing\Client as TraceClient;
use HaakCo\Custd\Tracing\Config as TraceConfig;
use HaakCo\Custd\Tracing\SendPause;
use HaakCo\LaravelCustd\Jobs\ResendErrorReport;
use Illuminate\Contracts\Http\Kernel as HttpKernelContract;
use Illuminate\Database\Events\QueryExecuted;
use Illuminate\Foundation\Http\Kernel as HttpKernel;
use Illuminate\Queue\Events\JobExceptionOccurred;
use Illuminate\Queue\Events\JobFailed;
use Illuminate\Queue\Events\JobProcessed;
use Illuminate\Queue\Events\JobProcessing;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;

final class CustdServiceProvider extends ServiceProvider
{
    private const WARNING_SECONDS = 3600;

    private const RESENDS_PER_MINUTE = 10;

    private const DRIVERS_THAT_DO_NOT_WAIT = [null, "null", "sync", "deferred", "background"];

    public function register(): void
    {
        $this->mergeConfigFrom(__DIR__ . "/../config/custd.php", "custd");

        $this->app->singleton("custd", function (): CustdClient {
            $config = $this->app["config"]->get("custd", []);
            return new CustdClient(
                rtrim((string) ($config["base_url"] ?? ""), "/"),
                $this->token($config),
                $this->options($config),
            );
        });

        $this->app->alias("custd", CustdClient::class);

        $this->app->singleton(AppClient::class, function (): AppClient {
            return $this->app->make(CustdClient::class)->app();
        });

        $this->app->singleton(ApplicationTokenVerifier::class, function (): ApplicationTokenVerifier {
            $config = $this->app["config"]->get("custd", []);
            $appConfig = is_array($config["app"] ?? null) ? $config["app"] : [];
            $jwksUrl = trim((string) ($appConfig["jwks_url"] ?? ""));

            return new ApplicationTokenVerifier(new ApplicationTokenVerifierConfig(
                issuer: (string) ($appConfig["issuer"] ?? ""),
                audience: (string) ($appConfig["audience"] ?? ""),
                environmentId: (string) ($appConfig["environment_id"] ?? ""),
                jwksUrl: $jwksUrl !== "" ? $jwksUrl : null,
                keyRefreshIntervalSeconds: (int) ($appConfig["key_refresh_interval_seconds"] ?? ApplicationTokenVerifierConfig::DEFAULT_KEY_REFRESH_INTERVAL_SECONDS),
                leewaySeconds: (int) ($appConfig["leeway_seconds"] ?? ApplicationTokenVerifierConfig::DEFAULT_LEEWAY_SECONDS),
            ));
        });

        // Scoped, so the 20-error ceiling restarts for each request and each queued job.
        $this->app->scoped(
            ErrorReporter::class,
            fn (): ErrorReporter => ErrorReporter::fromConfig(
                $this->app["config"]->get("custd", []),
                tracer: $this->app->bound(RequestTracer::class) ? $this->app->make(RequestTracer::class) : null,
                queue: $this->errorQueue(),
            ),
        );

        $this->app->singleton(TraceClient::class, fn (): TraceClient => new TraceClient($this->traceConfig()));
    }

    public function boot(): void
    {
        $this->publishes([
            __DIR__ . "/../config/custd.php" => config_path("custd.php"),
        ], "custd-config");
        $this->startTracing();
    }

    /** Without a valid key nothing is built, and the application runs as if this package had no tracing. */
    private function startTracing(): void
    {
        if ((string) $this->app["config"]->get("custd.traces.key", "") === "") {
            return;
        }
        try {
            // Made here and not when first used, because Octane copies the application for each request.
            $tracer = new RequestTracer($this->app->make(TraceClient::class));
        } catch (\InvalidArgumentException) {
            $this->warnOfInvalidTracing();

            return;
        }
        $this->app->instance(RequestTracer::class, $tracer);

        $this->callAfterResolving(HttpKernelContract::class, static function (HttpKernelContract $kernel): void {
            if ($kernel instanceof HttpKernel) {
                $kernel->prependMiddleware(TraceRequests::class);
            }
        });
        $events = $this->app["events"];
        $events->listen(QueryExecuted::class, static fn (QueryExecuted $event) => $tracer->recordQuery($event));
        $events->listen(JobProcessing::class, static fn (JobProcessing $event) => $tracer->startJob($event->job));
        $events->listen(JobFailed::class, static fn (JobFailed $event) => $tracer->failJob($event->job, $event->exception));
        $events->listen(JobProcessed::class, static fn (JobProcessed $event) => $tracer->finishJob($event->job));
        $events->listen(JobExceptionOccurred::class, static fn (JobExceptionOccurred $event) => $tracer->finishJob($event->job, $event->exception));
    }

    /** PHP-FPM starts the application for each request, so there it is said once an hour. */
    private function warnOfInvalidTracing(): void
    {
        $key = (string) $this->app["config"]->get("custd.traces.key");
        $said = new SendPause(SendPause::markerFor($key, PHP_SAPI, $_SERVER), self::WARNING_SECONDS);
        $now = time() * 1_000_000_000;
        if ($said->isOn($now)) {
            return;
        }
        $said->start($now);
        $this->app->make("log")->warning(TraceConfig::INVALID_WARNING);
    }

    /**
     * Null when reports are not sent again: it is off, or the queue would run the job inside this request.
     *
     * @return null|\Closure(Resend):mixed
     */
    private function errorQueue(): ?\Closure
    {
        $config = $this->app["config"];
        $driver = $config->get("queue.connections." . $config->get("queue.default") . ".driver");
        if (!$config->get("custd.errors.resend", false) || in_array($driver, self::DRIVERS_THAT_DO_NOT_WAIT, true)) {
            return null;
        }

        // Only first tries are counted, so an outage adds a bounded number of jobs.
        return static fn (Resend $resend): mixed => $resend->resends > 0
            ? ResendErrorReport::dispatch($resend)
            : RateLimiter::attempt("custd-error-resend", self::RESENDS_PER_MINUTE, static fn () => ResendErrorReport::dispatch($resend));
    }

    private function traceConfig(): TraceConfig
    {
        $config = $this->app["config"]->get("custd", []);
        $traces = is_array($config["traces"] ?? null) ? $config["traces"] : [];
        $errors = is_array($config["errors"] ?? null) ? $config["errors"] : [];

        return new TraceConfig(
            (string) ($traces["key"] ?? ""),
            (string) ($traces["service_name"] ?? ""),
            (string) ($config["base_url"] ?? ""),
            (string) ($errors["environment"] ?? ""),
            (string) ($errors["release"] ?? ""),
            (string) ($errors["commit"] ?? ""),
            TraceConfig::sampleFrom((string) ($traces["sample"] ?? "")),
            TraceConfig::slowMsFrom((string) ($traces["slow_ms"] ?? "")),
        );
    }

    /**
     * @param array<string, mixed> $config
     */
    private function token(array $config): ?string
    {
        $token = (string) ($config["token"] ?? "");
        return $token !== "" ? $token : null;
    }

    /**
     * @param array<string, mixed> $config
     * @return array<string, mixed>
     */
    private function options(array $config): array
    {
        // Named after the typed filter, which only accepts arrays: Custd
        // reports Laravel consumers apart from raw PHP ones.
        $options = array_filter([
            "oauth" => $this->oauthOptions($config["oauth"] ?? []),
            "batch" => $this->batchOptions($config["batch"] ?? []),
            "queue" => $this->queueOptions($config["queue"] ?? []),
        ], static fn (?array $value): bool => $value !== null);
        $options["product"] = "laravel";

        $appConfig = is_array($config["app"] ?? null) ? $config["app"] : [];
        foreach ([
            "environment_id" => "environment_id",
            "issuer" => "issuer",
            "audience" => "application_audience",
            "native_audience" => "application_native_audience",
            "jwks_url" => "jwks_url",
        ] as $configKey => $optionKey) {
            $value = trim((string) ($appConfig[$configKey] ?? ""));
            if ($value !== "") {
                $options[$optionKey] = $value;
            }
        }

        $errorsConfig = is_array($config["errors"] ?? null) ? $config["errors"] : [];
        $writeKey = trim((string) ($errorsConfig["write_key"] ?? ""));
        if ($writeKey !== "") {
            $options["error_write_key"] = $writeKey;
        }

        return $options;
    }

    /**
     * @param mixed $config
     * @return array<string, mixed>|null
     */
    private function oauthOptions(mixed $config): ?array
    {
        if (!is_array($config) || (string) ($config["client_id"] ?? "") === "") {
            return null;
        }

        return [
            "client_id" => (string) $config["client_id"],
            "client_secret" => (string) ($config["client_secret"] ?? ""),
            "token_url" => (string) ($config["token_url"] ?? ""),
            "audience" => (string) ($config["audience"] ?? ""),
            "scopes" => array_values($config["scopes"] ?? []),
        ];
    }

    /**
     * @param mixed $config
     * @return array{max_batch_size:int}|null
     */
    private function batchOptions(mixed $config): ?array
    {
        if (!is_array($config)) {
            return null;
        }

        $maxBatchSize = (int) ($config["max_batch_size"] ?? 0);
        return $maxBatchSize > 0 ? ["max_batch_size" => $maxBatchSize] : null;
    }

    /**
     * @param mixed $config
     * @return array{enabled:bool, max_size:int, store?:QueueStore}|null
     */
    private function queueOptions(mixed $config): ?array
    {
        if (!is_array($config)) {
            return null;
        }

        $options = [
            "enabled" => (bool) ($config["enabled"] ?? false),
            "max_size" => (int) ($config["max_size"] ?? 1000),
        ];
        $store = $this->queueStore($config);
        if ($store !== null) {
            $options["store"] = $store;
        }
        return $options;
    }

    /**
     * @param array<string, mixed> $config
     */
    private function queueStore(array $config): ?QueueStore
    {
        $storeClass = $config["store"] ?? null;
        if (!is_string($storeClass) || $storeClass === "") {
            return null;
        }
        if ($storeClass === FileQueueStore::class) {
            return new FileQueueStore((string) ($config["path"] ?? storage_path("framework/cache/custd-queue.json")));
        }
        $store = $this->app->make($storeClass);
        if (!$store instanceof QueueStore) {
            throw new \InvalidArgumentException("custd.queue.store must implement " . QueueStore::class);
        }
        return $store;
    }
}

<?php

declare(strict_types=1);

namespace HaakCo\LaravelCustd;

use HaakCo\Custd\ErrorTracking\CaptureMode;
use HaakCo\Custd\ErrorTracking\CaptureOutcome;
use HaakCo\Custd\ErrorTracking\CaptureRequest;
use HaakCo\Custd\ErrorTracking\CaptureResult;
use HaakCo\Custd\ErrorTracking\Client;
use HaakCo\Custd\ErrorTracking\Config;
use HaakCo\Custd\ErrorTracking\Resend;
use Illuminate\Foundation\Configuration\Exceptions;

/**
 * Sends the application's reported exceptions to Custd error tracking. It is bound per request and
 * per queued job, so one request or job sends at most 20 errors. Reporting never throws and never
 * replaces Laravel's own logging.
 */
final class ErrorReporter
{
    private ?Client $client = null;

    /**
     * @param null|callable(\HaakCo\Custd\ErrorTracking\DeliveryRequest):(int|\HaakCo\Custd\DeliveryAnswer) $transport
     * @param null|\Closure(Resend):mixed $queue Puts a report that Custd could not take on a queue. Null gives it up.
     */
    public function __construct(
        private readonly ?Config $config,
        private readonly mixed $transport = null,
        private readonly ?RequestTracer $tracer = null,
        private readonly ?\Closure $queue = null,
    ) {
    }

    /** Call from `withExceptions()` in bootstrap/app.php. */
    public static function handles(Exceptions $exceptions): void
    {
        $exceptions->reportable(static function (\Throwable $error): void {
            try {
                app(self::class)->report($error);
            } catch (\Throwable) {
                // An exception reported before this package is registered must still reach Laravel's log.
            }
        });
    }

    /**
     * @param array<string, mixed> $config The `custd` configuration.
     * @param null|callable(\HaakCo\Custd\ErrorTracking\DeliveryRequest):(int|\HaakCo\Custd\DeliveryAnswer) $transport
     * @param null|\Closure(Resend):mixed $queue
     */
    public static function fromConfig(array $config, ?callable $transport = null, ?RequestTracer $tracer = null, ?\Closure $queue = null): self
    {
        $errors = is_array($config["errors"] ?? null) ? $config["errors"] : [];
        $release = (string) ($errors["release"] ?? "");
        try {
            return new self(new Config(
                (string) ($config["base_url"] ?? ""),
                (string) ($errors["write_key"] ?? ""),
                (string) ($errors["environment"] ?? ""),
                $release !== "" ? $release : null,
                repoRoot: (string) ($errors["repo_root"] ?? ""),
                commit: (string) ($errors["commit"] ?? ""),
                repoPath: (string) ($errors["repo_path"] ?? ""),
            ), $transport, $tracer, $queue);
        } catch (\InvalidArgumentException) {
            // Missing or malformed configuration means error tracking is off.
            return new self(null);
        }
    }

    public function report(\Throwable $error): CaptureResult
    {
        $client = $this->client();
        if ($client === null) {
            return new CaptureResult(CaptureOutcome::Unavailable);
        }
        $ids = $this->tracer?->reportError($error);

        return $this->queued($client->captureException(
            new CaptureRequest($error, CaptureMode::Unhandled, traceId: $ids?->traceId, spanId: $ids?->spanId),
        ));
    }

    /** The queued job calls this. */
    public function resend(Resend $resend): CaptureResult
    {
        $client = $this->client();

        return $client === null ? new CaptureResult(CaptureOutcome::Unavailable) : $this->queued($client->resend($resend));
    }

    private function queued(CaptureResult $result): CaptureResult
    {
        if ($result->resend !== null && $this->queue !== null) {
            try {
                ($this->queue)($result->resend);
            } catch (\Throwable) {
                // The queue can be down for the same reason. The report is lost, and the application goes on.
            }
        }

        return $result;
    }

    private function client(): ?Client
    {
        if ($this->config === null) {
            return null;
        }

        return $this->client ??= new Client($this->config, $this->transport);
    }
}

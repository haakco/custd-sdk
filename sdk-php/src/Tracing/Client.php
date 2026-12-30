<?php

declare(strict_types=1);

namespace HaakCo\Custd\Tracing;

use HaakCo\Custd\SingleAttemptPost;

/**
 * Collects one trace for each request or queued job, and sends a sample of them and every one that failed or was slow.
 * Call start, recordQuery for each query, finish, and after the response is out, send.
 */
final class Client
{
    /** Bounds what one process adds to its sample when everything fails at once. */
    private const MAX_KEPT_PER_MINUTE = 120;

    private const MINUTE_NS = 60_000_000_000;

    private const CONNECT_TIMEOUT_MS = 1000;

    /** The process that sends waits for the answer, and with it the next request, so a slower send counts as a failed one. */
    private const MAX_SEND_NS = 500_000_000;

    /** A job is expected to take longer than a request, so it is slow from this many times the limit. */
    private const JOB_SLOW_FACTOR = 10;

    private readonly OtlpEncoder $encoder;

    private readonly SendPause $pause;

    private int $minute = 0;

    private int $keptThisMinute = 0;

    /** @param null|callable(Delivery):int $transport Returns an HTTP status; throws on transport failure. */
    public function __construct(private readonly Config $config, private readonly mixed $transport = null, ?SendPause $pause = null)
    {
        $this->pause = $pause ?? new SendPause(SendPause::markerFor($config->key, PHP_SAPI, $_SERVER));
        $this->encoder = new OtlpEncoder($config);
    }

    /** @param ?string $traceparent The caller's W3C header. Its sampled flag is ignored: callers do not decide what is sent. */
    public function start(?string $traceparent = null): Trace
    {
        $caller = TraceIds::fromTraceparent($traceparent);
        $traceId = $caller !== null ? $caller->traceId : ($this->config->newId)(16);

        return new Trace(
            new TraceIds($traceId, ($this->config->newId)(8)),
            $caller?->spanId,
            ($this->config->random)() < $this->config->sample,
            $this->now(),
        );
    }

    /**
     * Add a query that just ended.
     *
     * @param string $system The OpenTelemetry db.system.name, such as postgresql.
     * @param string $sql The query as the database got it. Its values are taken out before anything is sent.
     */
    public function recordQuery(Trace $trace, string $system, string $sql, float $durationMs): void
    {
        $durationNs = max(0, (int) round($durationMs * 1_000_000));
        $trace->add(new Query($system, $sql, $this->now() - $durationNs, $durationNs));
    }

    /**
     * Call this for an error that is captured while the trace goes on. The trace is then sent, also when the request
     * ends well. Returns the ids for the error, or null when this minute's limit leaves no room for the trace.
     */
    public function reportError(Trace $trace): ?TraceIds
    {
        $trace->markErrorReported();

        return $trace->isSampled || $this->hasRoomToKeep() ? $trace->ids : null;
    }

    /** Ends a trace. Null when it is not to be sent. */
    public function finish(Trace $trace, Outcome $outcome): ?Delivery
    {
        $endNs = $this->now();
        $kept = null;
        if (! $trace->isSampled) {
            $kept = $this->reasonToKeep($trace, $outcome, $endNs);
            if ($kept === null || ! $this->hasRoomToKeep()) {
                return null;
            }
            $this->keptThisMinute++;
        }

        return new Delivery(
            $this->config->url,
            ['Authorization' => 'Bearer '.$this->config->key, 'Content-Type' => 'application/json'],
            $this->encoder->encode($trace, $outcome, $endNs, $kept),
        );
    }

    /**
     * Tries once, and not at all for 30 seconds after a failure or a send that took longer than half a second. False
     * means that Custd did not get the trace; it is lost, and nothing is thrown.
     */
    public function send(Delivery $delivery): bool
    {
        $startNs = $this->now();
        if ($this->pause->isOn($startNs)) {
            return false;
        }
        $isAccepted = $this->isAccepted($delivery);
        $endNs = $this->now();
        if (! $isAccepted || $endNs - $startNs > self::MAX_SEND_NS) {
            $this->pause->start($endNs);
        }

        return $isAccepted;
    }

    private function isAccepted(Delivery $delivery): bool
    {
        try {
            $status = $this->transport !== null ? ($this->transport)($delivery) : self::post($delivery);

            return $status >= 200 && $status < 300;
        } catch (\Throwable) {
            return false;
        }
    }

    private function reasonToKeep(Trace $trace, Outcome $outcome, int $endNs): ?KeptReason
    {
        if ($outcome->hasFailed || $trace->hasReportedError()) {
            return KeptReason::Error;
        }
        $slowMs = $this->config->slowMs * ($outcome->kind === SpanKind::Consumer ? self::JOB_SLOW_FACTOR : 1);

        return $endNs - $trace->startNs >= $slowMs * 1_000_000 ? KeptReason::Slow : null;
    }

    private function hasRoomToKeep(): bool
    {
        $minute = intdiv($this->now(), self::MINUTE_NS);
        if ($minute !== $this->minute) {
            $this->minute = $minute;
            $this->keptThisMinute = 0;
        }

        return $this->keptThisMinute < self::MAX_KEPT_PER_MINUTE;
    }

    private function now(): int
    {
        return ($this->config->clock)();
    }

    private static function post(Delivery $delivery): int
    {
        $headers = [];
        foreach ($delivery->headers as $name => $value) {
            $headers[] = "$name: $value";
        }

        return SingleAttemptPost::send($delivery->url, $delivery->body, $headers, self::CONNECT_TIMEOUT_MS)->status;
    }
}

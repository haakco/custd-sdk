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

    private readonly OtlpEncoder $encoder;

    private int $minute = 0;

    private int $keptThisMinute = 0;

    /** @param null|callable(Delivery):int $transport Returns an HTTP status; throws on transport failure. */
    public function __construct(private readonly Config $config, private readonly mixed $transport = null)
    {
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

    /** The ids for an error captured in this trace, or null when the trace can no longer be sent. */
    public function idsFor(Trace $trace): ?TraceIds
    {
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

    /** Tries once. False means that Custd did not take the trace; it is lost, and nothing is thrown. */
    public function send(Delivery $delivery): bool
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
        if ($outcome->hasFailed) {
            return KeptReason::Error;
        }

        return $endNs - $trace->startNs >= $this->config->slowMs * 1_000_000 ? KeptReason::Slow : null;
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

        return SingleAttemptPost::send($delivery->url, $delivery->body, $headers, self::CONNECT_TIMEOUT_MS);
    }
}

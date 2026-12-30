<?php

declare(strict_types=1);

namespace HaakCo\Custd\Tracing;

/**
 * Writes a finished trace as an OTLP/HTTP JSON request.
 *
 * @internal
 */
final readonly class OtlpEncoder
{
    private const STATUS_ERROR = 2;

    public function __construct(private Config $config)
    {
    }

    public function encode(Trace $trace, Outcome $outcome, int $endNs, ?KeptReason $kept): string
    {
        $spans = [$this->rootSpan($trace, $outcome, $endNs, $kept)];
        foreach ($trace->longestQueries() as $query) {
            $spans[] = $this->querySpan($trace, $query, $kept);
        }
        $resource = self::attributes([
            'service.name' => $this->config->serviceName,
            'service.version' => $this->config->release,
            'deployment.environment.name' => $this->config->environment,
            'vcs.ref.head.revision' => $this->config->commit,
            'telemetry.sdk.name' => 'custd',
        ]);

        return json_encode(
            ['resourceSpans' => [['resource' => ['attributes' => $resource], 'scopeSpans' => [['spans' => $spans]]]]],
            JSON_THROW_ON_ERROR | JSON_INVALID_UTF8_SUBSTITUTE | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE,
        );
    }

    /** @return array<string, mixed> */
    private function rootSpan(Trace $trace, Outcome $outcome, int $endNs, ?KeptReason $kept): array
    {
        $span = self::span($trace->ids, $trace->parentSpanId, $outcome->name, $outcome->kind, $trace->startNs, $endNs, [
            'http.route' => $outcome->route,
            'http.request.method' => $outcome->method,
            'http.response.status_code' => $outcome->statusCode,
            'error.type' => $outcome->hasFailed ? $outcome->errorType : null,
            'db.query.count' => $trace->queryCount(),
            'db.duration_ms' => $trace->queryDurationMs(),
        ], $kept);
        if ($outcome->hasFailed) {
            $span['status'] = ['code' => self::STATUS_ERROR];
        }

        return $span;
    }

    /** @return array<string, mixed> */
    private function querySpan(Trace $trace, Query $query, ?KeptReason $kept): array
    {
        $ids = new TraceIds($trace->ids->traceId, ($this->config->newId)(8));

        return self::span($ids, $trace->ids->spanId, $query->system, SpanKind::Client, $query->startNs, $query->startNs + $query->durationNs, [
            'db.system.name' => $query->system,
            'db.query.text' => SqlText::withoutValues($query->system, $query->sql),
        ], $kept);
    }

    /**
     * @param array<string, null|float|int|string> $attributes
     * @return array<string, mixed>
     */
    private static function span(TraceIds $ids, ?string $parentSpanId, string $name, SpanKind $kind, int $startNs, int $endNs, array $attributes, ?KeptReason $kept): array
    {
        return array_filter([
            'traceId' => $ids->traceId,
            'spanId' => $ids->spanId,
            'parentSpanId' => $parentSpanId,
            'name' => $name,
            'kind' => $kind->value,
            'startTimeUnixNano' => (string) $startNs,
            // The system clock can be set back while a request runs, and Custd refuses a span that ends before it starts.
            'endTimeUnixNano' => (string) max($startNs, $endNs),
            'attributes' => self::attributes([...$attributes, 'custd.trace.kept' => $kept?->value]),
        ], static fn (mixed $value): bool => $value !== null);
    }

    /**
     * @param array<string, null|float|int|string> $values Null and empty values are left out.
     * @return list<array{key: string, value: array<string, float|string>}>
     */
    private static function attributes(array $values): array
    {
        $attributes = [];
        foreach ($values as $key => $value) {
            if ($value === null || $value === '') {
                continue;
            }
            $attributes[] = ['key' => $key, 'value' => match (true) {
                is_int($value) => ['intValue' => (string) $value],
                is_float($value) => ['doubleValue' => $value],
                default => ['stringValue' => $value],
            }];
        }

        return $attributes;
    }
}

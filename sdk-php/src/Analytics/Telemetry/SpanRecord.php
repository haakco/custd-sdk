<?php

declare(strict_types=1);

namespace HaakCo\Custd\Analytics\Telemetry;

use HaakCo\Custd\Fields;

/** One span of a trace waterfall. */
final readonly class SpanRecord
{
    public function __construct(
        public string $spanId,
        public string $serviceName,
        public string $startTime,
        public int $durationMs,
        public ?string $parentSpanId = null,
        public ?string $route = null,
        public ?string $statusCode = null,
        public ?int $httpStatus = null,
        public ?string $dbSystem = null,
        public ?string $dbSqlShape = null,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'spanId'),
            Fields::string($payload, 'serviceName'),
            Fields::string($payload, 'startTime'),
            Fields::integer($payload, 'durationMs'),
            Fields::optionalString($payload, 'parentSpanId'),
            Fields::optionalString($payload, 'route'),
            Fields::optionalString($payload, 'statusCode'),
            Fields::optionalInteger($payload, 'httpStatus'),
            Fields::optionalString($payload, 'dbSystem'),
            Fields::optionalString($payload, 'dbSqlShape'),
        );
    }
}

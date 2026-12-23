<?php

declare(strict_types=1);

namespace HaakCo\Custd\Analytics\Telemetry;

use HaakCo\Custd\Fields;

/** Health of one service route. telemetryCoverage (a TelemetryCoverage value) tells uninstrumented code from healthy code. */
final readonly class RuntimeHealth
{
    public function __construct(
        public string $serviceName,
        public int $openErrors,
        public float $errorRate,
        public int $p95Ms,
        public string $telemetryCoverage,
        public ?string $route = null,
        public ?string $lastSeenAt = null,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'serviceName'),
            Fields::integer($payload, 'openErrors'),
            Fields::number($payload, 'errorRate'),
            Fields::integer($payload, 'p95Ms'),
            Fields::string($payload, 'telemetryCoverage'),
            Fields::optionalString($payload, 'route'),
            Fields::optionalString($payload, 'lastSeenAt'),
        );
    }
}

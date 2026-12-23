<?php

declare(strict_types=1);

namespace HaakCo\Custd\Analytics\Telemetry;

use HaakCo\Custd\Fields;

/** One caller to callee edge with its call counts and estimated percentiles. */
final readonly class ServiceDependency
{
    public function __construct(
        public string $callerService,
        public string $calleeService,
        public string $callKind,
        public int $callCount,
        public int $errorCount,
        public int $p50Ms,
        public int $p95Ms,
        public int $p99Ms,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'callerService'),
            Fields::string($payload, 'calleeService'),
            Fields::string($payload, 'callKind'),
            Fields::integer($payload, 'callCount'),
            Fields::integer($payload, 'errorCount'),
            Fields::integer($payload, 'p50Ms'),
            Fields::integer($payload, 'p95Ms'),
            Fields::integer($payload, 'p99Ms'),
        );
    }
}

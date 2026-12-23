<?php

declare(strict_types=1);

namespace HaakCo\Custd\Analytics\Telemetry;

use HaakCo\Custd\Fields;

/** One scrubbed telemetry log record. */
final readonly class LogEntry
{
    public function __construct(
        public string $timestamp,
        public string $serviceName,
        public string $body,
        public ?string $environment = null,
        public ?string $severity = null,
        public ?string $route = null,
        public ?string $traceId = null,
        public ?string $commitSha = null,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'timestamp'),
            Fields::string($payload, 'serviceName'),
            Fields::string($payload, 'body'),
            Fields::optionalString($payload, 'environment'),
            Fields::optionalString($payload, 'severity'),
            Fields::optionalString($payload, 'route'),
            Fields::optionalString($payload, 'traceId'),
            Fields::optionalString($payload, 'commitSha'),
        );
    }
}

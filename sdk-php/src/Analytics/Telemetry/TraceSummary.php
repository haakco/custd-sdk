<?php

declare(strict_types=1);

namespace HaakCo\Custd\Analytics\Telemetry;

use HaakCo\Custd\Fields;

/** One trace's root service, duration and counts. */
final readonly class TraceSummary
{
    public function __construct(
        public string $traceId,
        public string $serviceName,
        public int $durationMs,
        public int $spanCount,
        public int $errorCount,
        public string $startTime,
        public ?string $siteUuid = null,
        public ?string $httpRoute = null,
        public ?int $statusCode = null,
        public ?string $commitSha = null,
        public ?string $releaseName = null,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'traceId'),
            Fields::string($payload, 'serviceName'),
            Fields::integer($payload, 'durationMs'),
            Fields::integer($payload, 'spanCount'),
            Fields::integer($payload, 'errorCount'),
            Fields::string($payload, 'startTime'),
            Fields::optionalString($payload, 'siteUuid'),
            Fields::optionalString($payload, 'httpRoute'),
            Fields::optionalInteger($payload, 'statusCode'),
            Fields::optionalString($payload, 'commitSha'),
            Fields::optionalString($payload, 'releaseName'),
        );
    }
}

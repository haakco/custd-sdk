<?php

declare(strict_types=1);

namespace HaakCo\Custd\Analytics\Telemetry;

use HaakCo\Custd\Fields;

/** One bounded investigation packet around an anchor. A signal Custd could not read is absent. */
final readonly class IncidentContext
{
    /**
     * @param list<LogEntry> $logs
     * @param list<ServiceDependency> $dependencies
     * @param list<string> $nextCalls
     */
    public function __construct(
        public string $anchor,
        public ?TraceDetail $trace = null,
        public array $logs = [],
        public ?RuntimeHealth $health = null,
        public array $dependencies = [],
        public mixed $codeEvidence = null,
        public array $nextCalls = [],
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        $trace = Fields::optionalObject($payload, 'trace');
        $health = Fields::optionalObject($payload, 'health');

        return new self(
            Fields::string($payload, 'anchor'),
            $trace === null ? null : TraceDetail::fromPayload($trace),
            array_map(LogEntry::fromPayload(...), Fields::optionalObjects($payload, 'logs') ?? []),
            $health === null ? null : RuntimeHealth::fromPayload($health),
            array_map(ServiceDependency::fromPayload(...), Fields::optionalObjects($payload, 'dependencies') ?? []),
            Fields::raw($payload, 'codeEvidence'),
            Fields::optionalStrings($payload, 'nextCalls') ?? [],
        );
    }
}

<?php

declare(strict_types=1);

namespace HaakCo\Custd\Analytics\Telemetry;

use HaakCo\Custd\Fields;

/** One trace's summary and its spans in start order. */
final readonly class TraceDetail
{
    /** @param list<SpanRecord> $spans */
    public function __construct(
        public TraceSummary $summary,
        public array $spans,
        public string $source,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            TraceSummary::fromPayload(Fields::object($payload, 'summary')),
            array_map(SpanRecord::fromPayload(...), Fields::objects($payload, 'spans')),
            Fields::string($payload, 'source'),
        );
    }
}

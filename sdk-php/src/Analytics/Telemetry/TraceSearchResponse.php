<?php

declare(strict_types=1);

namespace HaakCo\Custd\Analytics\Telemetry;

use HaakCo\Custd\Fields;

/** One page of matching traces; send cursor back while hasMore. */
final readonly class TraceSearchResponse
{
    /** @param list<TraceSummary> $data */
    public function __construct(
        public array $data,
        public int $count,
        public bool $hasMore,
        public string $source,
        public ?string $cursor = null,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            array_map(TraceSummary::fromPayload(...), Fields::objects($payload, 'data')),
            Fields::integer($payload, 'count'),
            Fields::boolean($payload, 'hasMore'),
            Fields::string($payload, 'source'),
            Fields::optionalString($payload, 'cursor'),
        );
    }
}

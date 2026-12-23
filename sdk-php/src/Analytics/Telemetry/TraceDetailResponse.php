<?php

declare(strict_types=1);

namespace HaakCo\Custd\Analytics\Telemetry;

use HaakCo\Custd\Fields;

/** One trace waterfall; count is its number of spans. */
final readonly class TraceDetailResponse
{
    public function __construct(
        public TraceDetail $data,
        public int $count,
        public bool $hasMore,
        public string $source,
        public ?string $cursor = null,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            TraceDetail::fromPayload(Fields::object($payload, 'data')),
            Fields::integer($payload, 'count'),
            Fields::boolean($payload, 'hasMore'),
            Fields::string($payload, 'source'),
            Fields::optionalString($payload, 'cursor'),
        );
    }
}

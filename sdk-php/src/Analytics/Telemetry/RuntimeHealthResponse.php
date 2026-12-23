<?php

declare(strict_types=1);

namespace HaakCo\Custd\Analytics\Telemetry;

use HaakCo\Custd\Fields;

/** The runtime health of the queried service route. */
final readonly class RuntimeHealthResponse
{
    public function __construct(
        public RuntimeHealth $data,
        public int $count,
        public bool $hasMore,
        public string $source,
        public ?string $cursor = null,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            RuntimeHealth::fromPayload(Fields::object($payload, 'data')),
            Fields::integer($payload, 'count'),
            Fields::boolean($payload, 'hasMore'),
            Fields::string($payload, 'source'),
            Fields::optionalString($payload, 'cursor'),
        );
    }
}

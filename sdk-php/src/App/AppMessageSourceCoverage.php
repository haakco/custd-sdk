<?php

declare(strict_types=1);

namespace HaakCo\Custd\App;

use HaakCo\Custd\Fields;

/** What one observation source saw: native, wacli, export or apple_reader. */
final readonly class AppMessageSourceCoverage
{
    public function __construct(
        public string $source,
        public int $messages,
        public int $observations,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'source'),
            Fields::integer($payload, 'messages'),
            Fields::integer($payload, 'observations'),
        );
    }
}

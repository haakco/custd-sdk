<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\App;

use HaakCo\Custd\Fields;

/** Monthly app processing usage summary returned by processing-api. */
final readonly class AppProcessingUsage
{
    public function __construct(
        public string $monthKey,
        public int $spendMicrosUsd,
        public int $capMicrosUsd,
        public int $platformMaxCapMicrosUsd,
        public int $fallbackJobsCount,
        public int $visionJobsCount,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'monthKey'),
            Fields::integer($payload, 'spendMicrosUsd'),
            Fields::integer($payload, 'capMicrosUsd'),
            Fields::integer($payload, 'platformMaxCapMicrosUsd'),
            Fields::integer($payload, 'fallbackJobsCount'),
            Fields::integer($payload, 'visionJobsCount'),
        );
    }
}

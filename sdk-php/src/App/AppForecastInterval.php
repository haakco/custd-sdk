<?php

declare(strict_types=1);

namespace HaakCo\Custd\App;

use HaakCo\Custd\Fields;

/**
 * Forecast completion interval for an app plan part.
 */
final readonly class AppForecastInterval
{
    public function __construct(
        public float $confidence,
        public string $lower,
        public string $upper,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::number($payload, 'confidence'),
            Fields::string($payload, 'lower'),
            Fields::string($payload, 'upper'),
        );
    }

    /** @return array<string, mixed> */
    public function serialise(): array
    {
        return [
            'confidence' => $this->confidence,
            'lower' => $this->lower,
            'upper' => $this->upper,
        ];
    }
}

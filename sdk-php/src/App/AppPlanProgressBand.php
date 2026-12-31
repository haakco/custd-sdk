<?php

declare(strict_types=1);

namespace HaakCo\Custd\App;

use HaakCo\Custd\Fields;

/**
 * One projected completion band on a plan forecast timeline.
 */
final readonly class AppPlanProgressBand
{
    public function __construct(
        public string $at,
        public float $lower,
        public float $median,
        public float $upper,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'at'),
            Fields::number($payload, 'lower'),
            Fields::number($payload, 'median'),
            Fields::number($payload, 'upper'),
        );
    }

    /** @return array<string, mixed> */
    public function serialise(): array
    {
        return [
            'at' => $this->at,
            'lower' => $this->lower,
            'median' => $this->median,
            'upper' => $this->upper,
        ];
    }
}

<?php

declare(strict_types=1);

namespace HaakCo\Custd\App;

use HaakCo\Custd\Fields;

/**
 * One observed completion count on a plan forecast timeline.
 */
final readonly class AppPlanProgressPoint
{
    public function __construct(
        public string $at,
        public int $completed,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'at'),
            Fields::integer($payload, 'completed'),
        );
    }

    /** @return array<string, mixed> */
    public function serialise(): array
    {
        return [
            'at' => $this->at,
            'completed' => $this->completed,
        ];
    }
}

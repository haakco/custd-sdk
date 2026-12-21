<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\Site;

/** Request to rotate a mobile error key with an optional overlap grace window (0..168 hours; server defaults to 24). */
final readonly class MobileErrorKeyRotateRequest
{
    public function __construct(
        public ?int $overlapHours = null,
    ) {
        if ($this->overlapHours !== null && ($this->overlapHours < 0 || $this->overlapHours > 168)) {
            throw new \InvalidArgumentException('overlapHours must be between 0 and 168');
        }
    }

    /** @return array<string, int> */
    public function serialise(): array
    {
        if ($this->overlapHours === null) {
            return [];
        }

        return ['overlapHours' => $this->overlapHours];
    }
}

<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\Site;

use HaakCo\Custd\Fields;

/** Updated mobile error intake kill-switch state for a Site. */
final readonly class MobileErrorIntakeResponse
{
    public function __construct(
        public bool $mobileErrorIntakeEnabled,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::boolean($payload, 'mobileErrorIntakeEnabled'),
        );
    }
}

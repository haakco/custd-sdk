<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\App;

use HaakCo\Custd\Fields;

/**
 * AppRealtimePublishResult counts how many changes the server accepted (202).
 */
final readonly class AppRealtimePublishResult
{
    public function __construct(
        public int $accepted,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::integer($payload, 'accepted'),
        );
    }
}

<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\App;

use HaakCo\Custd\Fields;

/**
 * AppRealtimeWindowCounts summarises a realtime event counter over the last hour and last 24 hours.
 */
final readonly class AppRealtimeWindowCounts
{
    public function __construct(
        public int $lastHour,
        public int $last24Hours,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::integer($payload, 'lastHour'),
            Fields::integer($payload, 'last24Hours'),
        );
    }
}

<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\App;

use HaakCo\Custd\Fields;

/**
 * AppRealtimeStatus reports visible realtime live-update state for an app environment.
 */
final readonly class AppRealtimeStatus
{
    public function __construct(
        public string $state,
        public AppRealtimeWindowCounts $accepted,
        public AppRealtimeWindowCounts $rateLimited,
        public AppRealtimeWindowCounts $refused,
        public int $connections,
        public int $subscriptions,
        public AppRealtimeLimits $limits,
        public ?string $lastPublishedAt = null,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'state'),
            AppRealtimeWindowCounts::fromPayload(Fields::object($payload, 'accepted')),
            AppRealtimeWindowCounts::fromPayload(Fields::object($payload, 'rateLimited')),
            AppRealtimeWindowCounts::fromPayload(Fields::object($payload, 'refused')),
            Fields::integer($payload, 'connections'),
            Fields::integer($payload, 'subscriptions'),
            AppRealtimeLimits::fromPayload(Fields::object($payload, 'limits')),
            Fields::optionalString($payload, 'lastPublishedAt'),
        );
    }
}

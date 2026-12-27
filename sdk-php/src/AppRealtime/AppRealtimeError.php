<?php

declare(strict_types=1);

namespace HaakCo\Custd\AppRealtime;

/**
 * Reports a server `refused` or `error` frame for the connection or a specific subscription.
 */
final readonly class AppRealtimeError
{
    public function __construct(
        public string $code,
        public ?string $message = null,
        public ?string $channel = null,
        public ?string $subscription = null,
    ) {
    }
}

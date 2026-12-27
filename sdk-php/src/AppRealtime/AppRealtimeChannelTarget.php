<?php

declare(strict_types=1);

namespace HaakCo\Custd\AppRealtime;

use HaakCo\Custd\Admin\App\AppRealtimeGrant;

/**
 * Identifies one app realtime channel and supplies short-lived listen-only grants on demand.
 */
final readonly class AppRealtimeChannelTarget
{
    /**
     * @param \Closure(): AppRealtimeGrant $getGrant
     */
    public function __construct(
        public string $channel,
        public \Closure $getGrant,
    ) {
    }
}

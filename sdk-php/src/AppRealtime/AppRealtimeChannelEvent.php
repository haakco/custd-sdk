<?php

declare(strict_types=1);

namespace HaakCo\Custd\AppRealtime;

/**
 * Delivered when a watched app realtime channel starts or advances to a new revision.
 */
final readonly class AppRealtimeChannelEvent
{
    public const REASON_SUBSCRIBED = 'subscribed';
    public const REASON_PUSHED = 'pushed';

    public function __construct(
        public string $channel,
        public string $reason,
        public ?int $revision = null,
    ) {
    }
}

<?php

declare(strict_types=1);

namespace HaakCo\Custd\AppRealtime;

use HaakCo\Custd\Admin\App\AppRealtimeGrant;

/**
 * Mutable per-subscription state tracked by AppPushSubscriber.
 *
 * @internal
 */
final class AppChannelEntry
{
    public ?AppRealtimeGrant $grant = null;
    public ?float $renewAt = null;
    public ?float $grantRetryAt = null;
    public bool $grantRetryForceFresh = false;
    public bool $grantRetryIsPlace = false;
    public int $grantRetries = 0;
    public bool $hasPlace = false;
    public float $limitedUntil = 0.0;
    public bool $active = true;

    public function __construct(
        public readonly string $name,
        public readonly AppRealtimeChannelTarget $target,
    ) {
    }

    public function clearTimers(): void
    {
        $this->renewAt = null;
        $this->grantRetryAt = null;
        $this->grantRetryForceFresh = false;
        $this->grantRetryIsPlace = false;
    }
}

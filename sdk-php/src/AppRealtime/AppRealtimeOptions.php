<?php

declare(strict_types=1);

namespace HaakCo\Custd\AppRealtime;

/**
 * Bounds and timing configuration for AppPushSubscriber.
 */
final readonly class AppRealtimeOptions
{
    /**
     * @param (\Closure(): float)|null $random Returns a float in [0, 1).
     * @param (\Closure(): float)|null $clock Returns current unix timestamp in seconds (fractional allowed).
     */
    public function __construct(
        public float $connectTimeoutSeconds = 10.0,
        public float $answerTimeoutSeconds = 15.0,
        public float $minRetrySeconds = 1.0,
        public float $maxRetrySeconds = 30.0,
        public float $minRefusedRetrySeconds = 120.0,
        public float $maxRefusedRetrySeconds = 300.0,
        public int $maxRefusedRetries = 3,
        public float $stableConnectionSeconds = 10.0,
        public float $grantRenewFraction = 0.8,
        public float $grantReuseMarginSeconds = 1.0,
        public int $maxFrameBytes = 1_048_576,
        public bool $verifyTls = true,
        public ?string $origin = null,
        public ?\Closure $random = null,
        public ?\Closure $clock = null,
    ) {
    }
}

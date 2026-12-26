<?php

declare(strict_types=1);

namespace HaakCo\Custd\Testing;

/**
 * One realtime channel update recorded by FakeCustd.
 */
final readonly class FakeLiveUpdate
{
    public function __construct(
        public string $slug,
        public string $channel,
        public int $revision,
    ) {
    }
}

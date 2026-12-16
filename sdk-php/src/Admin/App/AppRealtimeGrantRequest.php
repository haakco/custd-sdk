<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\App;

/**
 * AppRealtimeGrantRequest asks for a short-lived listen-only grant covering 1 to 16 channels for 60 to 900 seconds.
 */
final readonly class AppRealtimeGrantRequest
{
    /**
     * @param list<string> $channels
     */
    public function __construct(
        public array $channels,
        public int $ttlSeconds,
    ) {
    }

    /** @return array<string, mixed> */
    public function serialise(): array
    {
        return [
            'channels' => $this->channels,
            'ttlSeconds' => $this->ttlSeconds,
        ];
    }
}

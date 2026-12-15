<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\App;

/**
 * AppRealtimeChange announces that one app realtime channel moved to a newer positive revision.
 */
final readonly class AppRealtimeChange
{
    public function __construct(
        public string $channel,
        public int $revision,
    ) {
    }

    /** @return array<string, mixed> */
    public function serialise(): array
    {
        return [
            'channel' => $this->channel,
            'revision' => $this->revision,
        ];
    }
}

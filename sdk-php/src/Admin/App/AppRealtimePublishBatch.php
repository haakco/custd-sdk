<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\App;

/**
 * AppRealtimePublishBatch is 1 to 100 channel changes published together.
 */
final readonly class AppRealtimePublishBatch
{
    /**
     * @param list<AppRealtimeChange> $changes
     */
    public function __construct(
        public array $changes,
    ) {
    }

    /** @return array<string, mixed> */
    public function serialise(): array
    {
        return [
            'changes' => array_map(static fn (AppRealtimeChange $item): array => $item->serialise(), $this->changes),
        ];
    }
}

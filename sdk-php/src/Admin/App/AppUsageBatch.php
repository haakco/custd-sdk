<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\App;

/**
 * AppUsageBatch is 1 to 200 usage facts.
 */
final readonly class AppUsageBatch
{
    /**
     * @param list<AppUsageFact> $facts
     */
    public function __construct(
        public array $facts,
    ) {
    }

    /** @return array<string, mixed> */
    public function serialise(): array
    {
        return [
            'facts' => array_map(static fn (AppUsageFact $item): array => $item->serialise(), $this->facts),
        ];
    }
}

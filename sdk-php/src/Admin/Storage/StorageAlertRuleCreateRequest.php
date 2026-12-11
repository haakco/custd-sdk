<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\Storage;

final readonly class StorageAlertRuleCreateRequest
{
    public function __construct(
        public bool $enabled,
        public string $metric,
        public int $thresholdPercent,
    ) {
    }

    /** @return array<string, mixed> */
    public function serialise(): array
    {
        return [
            'enabled' => $this->enabled,
            'metric' => $this->metric,
            'thresholdPercent' => $this->thresholdPercent,
        ];
    }
}

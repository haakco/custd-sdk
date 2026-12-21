<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\Site;

/** Request to enable or disable a single mobile error key. */
final readonly class MobileErrorKeyEnabledRequest
{
    public function __construct(
        public bool $enabled,
    ) {
    }

    /** @return array{enabled: bool} */
    public function serialise(): array
    {
        return ['enabled' => $this->enabled];
    }
}

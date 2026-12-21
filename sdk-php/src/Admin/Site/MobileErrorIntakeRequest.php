<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\Site;

/** Request to toggle mobile error intake for a Site. */
final readonly class MobileErrorIntakeRequest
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

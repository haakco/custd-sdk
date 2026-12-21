<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\Site;

final readonly class ServerErrorSiteEnabledRequest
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

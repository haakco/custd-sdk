<?php

declare(strict_types=1);

namespace HaakCo\Custd\Analytics\Telemetry;

/** Which of a client's own systems to list. */
final readonly class SystemListQuery
{
    /**
     * @param string|null $search Part of a name, in any case.
     * @param SystemKind::*|null $kind
     * @param string|null $environment Value of deployment.environment.name.
     * @param string|null $cursor The cursor of the page before.
     */
    public function __construct(
        public ?string $search = null,
        public ?string $kind = null,
        public ?string $environment = null,
        public ?string $cursor = null,
        public ?int $limit = null,
    ) {
    }
}

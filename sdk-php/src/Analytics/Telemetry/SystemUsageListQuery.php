<?php

declare(strict_types=1);

namespace HaakCo\Custd\Analytics\Telemetry;

use HaakCo\Custd\ResourceUsage\Range;

/** Which of a client's own systems to report the usage of, and over which window. */
final readonly class SystemUsageListQuery
{
    /**
     * @param string|null $search Part of a name, in any case.
     * @param SystemKind::*|null $kind
     * @param string|null $environment Value of deployment.environment.name.
     * @param Range::*|null $range The window, ending now. Default 24h.
     * @param string|null $cursor The cursor of the page before.
     * @param int|null $limit 1 to 50. Default 50.
     */
    public function __construct(
        public ?string $search = null,
        public ?string $kind = null,
        public ?string $environment = null,
        public ?string $range = null,
        public ?string $cursor = null,
        public ?int $limit = null,
    ) {
    }
}

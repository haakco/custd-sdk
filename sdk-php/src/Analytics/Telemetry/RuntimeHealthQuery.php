<?php

declare(strict_types=1);

namespace HaakCo\Custd\Analytics\Telemetry;

/** The service route whose health to read, over the last windowHours (1 to 720, default 24). */
final readonly class RuntimeHealthQuery
{
    public function __construct(
        public ?string $serviceName = null,
        public ?string $route = null,
        public ?int $windowHours = null,
    ) {
    }
}

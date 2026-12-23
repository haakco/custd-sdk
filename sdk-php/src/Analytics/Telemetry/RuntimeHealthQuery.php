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

    /** @return array<string, mixed> */
    public function toQuery(): array
    {
        $body = [];
        if ($this->serviceName !== null) {
            $body['service'] = $this->serviceName;
        }
        if ($this->route !== null) {
            $body['route'] = $this->route;
        }
        if ($this->windowHours !== null) {
            $body['windowHours'] = $this->windowHours;
        }

        return $body;
    }
}

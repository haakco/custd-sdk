<?php

declare(strict_types=1);

namespace HaakCo\Custd\Analytics\Telemetry;

/** Selects the logs around one anchor time (RFC 3339, default now), windowNanoseconds either side (default 2 minutes). */
final readonly class LogContextRequest
{
    public function __construct(
        public ?string $serviceName = null,
        public ?string $traceId = null,
        public ?string $anchor = null,
        public ?int $windowNanoseconds = null,
        public ?int $limit = null,
    ) {
    }

    /** @return array<string, mixed> */
    public function serialise(): array
    {
        $body = [];
        if ($this->serviceName !== null) {
            $body['serviceName'] = $this->serviceName;
        }
        if ($this->traceId !== null) {
            $body['traceId'] = $this->traceId;
        }
        if ($this->anchor !== null) {
            $body['anchor'] = $this->anchor;
        }
        if ($this->windowNanoseconds !== null) {
            $body['window'] = $this->windowNanoseconds;
        }
        if ($this->limit !== null) {
            $body['limit'] = $this->limit;
        }

        return $body;
    }
}

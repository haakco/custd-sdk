<?php

declare(strict_types=1);

namespace HaakCo\Custd\Analytics\Telemetry;

/** Narrows a log search; an unset field does not filter. Times are RFC 3339. */
final readonly class LogFilter
{
    public function __construct(
        public ?string $serviceName = null,
        public ?string $severity = null,
        public ?string $traceId = null,
        public ?string $route = null,
        public ?string $contains = null,
        public ?string $from = null,
        public ?string $to = null,
        public ?int $limit = null,
        public ?string $cursor = null,
    ) {
    }

    /** @return array<string, mixed> */
    public function serialise(): array
    {
        $body = [];
        if ($this->serviceName !== null) {
            $body['serviceName'] = $this->serviceName;
        }
        if ($this->severity !== null) {
            $body['severity'] = $this->severity;
        }
        if ($this->traceId !== null) {
            $body['traceId'] = $this->traceId;
        }
        if ($this->route !== null) {
            $body['route'] = $this->route;
        }
        if ($this->contains !== null) {
            $body['contains'] = $this->contains;
        }
        if ($this->from !== null) {
            $body['from'] = $this->from;
        }
        if ($this->to !== null) {
            $body['to'] = $this->to;
        }
        if ($this->limit !== null) {
            $body['limit'] = $this->limit;
        }
        if ($this->cursor !== null) {
            $body['cursor'] = $this->cursor;
        }

        return $body;
    }
}

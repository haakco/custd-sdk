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
            $body['ServiceName'] = $this->serviceName;
        }
        if ($this->severity !== null) {
            $body['Severity'] = $this->severity;
        }
        if ($this->traceId !== null) {
            $body['TraceID'] = $this->traceId;
        }
        if ($this->route !== null) {
            $body['Route'] = $this->route;
        }
        if ($this->contains !== null) {
            $body['Contains'] = $this->contains;
        }
        if ($this->from !== null) {
            $body['From'] = $this->from;
        }
        if ($this->to !== null) {
            $body['To'] = $this->to;
        }
        if ($this->limit !== null) {
            $body['Limit'] = $this->limit;
        }
        if ($this->cursor !== null) {
            $body['Cursor'] = $this->cursor;
        }

        return $body;
    }
}

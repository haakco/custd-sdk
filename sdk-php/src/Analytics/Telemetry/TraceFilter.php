<?php

declare(strict_types=1);

namespace HaakCo\Custd\Analytics\Telemetry;

/** Narrows a trace search; an unset field does not filter. Times are RFC 3339. */
final readonly class TraceFilter
{
    public function __construct(
        public ?string $serviceName = null,
        public ?string $httpRoute = null,
        public ?int $minDurationMs = null,
        public ?bool $errorsOnly = null,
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
        if ($this->httpRoute !== null) {
            $body['HTTPRoute'] = $this->httpRoute;
        }
        if ($this->minDurationMs !== null) {
            $body['MinDurationMS'] = $this->minDurationMs;
        }
        if ($this->errorsOnly !== null) {
            $body['ErrorsOnly'] = $this->errorsOnly;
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

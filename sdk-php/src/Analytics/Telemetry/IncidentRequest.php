<?php

declare(strict_types=1);

namespace HaakCo\Custd\Analytics\Telemetry;

/** The incident to correlate; any one anchor is enough. Times are RFC 3339. */
final readonly class IncidentRequest
{
    public function __construct(
        public ?string $traceId = null,
        public ?string $issueUuid = null,
        public ?string $siteUuid = null,
        public ?string $service = null,
        public ?string $route = null,
        public ?string $from = null,
        public ?string $to = null,
    ) {
    }

    /** @return array<string, mixed> */
    public function serialise(): array
    {
        $body = [];
        if ($this->traceId !== null) {
            $body['TraceID'] = $this->traceId;
        }
        if ($this->issueUuid !== null) {
            $body['IssueUUID'] = $this->issueUuid;
        }
        if ($this->siteUuid !== null) {
            $body['SiteUUID'] = $this->siteUuid;
        }
        if ($this->service !== null) {
            $body['Service'] = $this->service;
        }
        if ($this->route !== null) {
            $body['Route'] = $this->route;
        }
        if ($this->from !== null) {
            $body['From'] = $this->from;
        }
        if ($this->to !== null) {
            $body['To'] = $this->to;
        }

        return $body;
    }
}

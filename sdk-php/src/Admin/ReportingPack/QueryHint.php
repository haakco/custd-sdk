<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\ReportingPack;

use HaakCo\Custd\Reporting\Data\ReportingComparisonPreset;
use HaakCo\Custd\Reporting\Data\RequestedFilter;

/** QueryHint is the reporting query a preview runs against its definition. */
final readonly class QueryHint
{
    /**
     * @param list<string> $metrics
     * @param list<string>|null $dimensions
     * @param ReportingComparisonPreset::*|null $comparison
     * @param list<RequestedFilter>|null $filters
     */
    public function __construct(
        public string $template,
        public array $metrics,
        public ?array $dimensions = null,
        public ?int $rangeDays = null,
        public ?string $comparison = null,
        public ?bool $countOnly = null,
        public ?string $dashboardKey = null,
        public ?array $filters = null,
        public ?string $from = null,
        public ?int $maxRows = null,
        public ?string $to = null,
        public ?string $widgetKey = null,
    ) {
    }

    /** @return array<string, mixed> */
    public function serialise(): array
    {
        $payload = ['template' => $this->template, 'metrics' => $this->metrics];
        if ($this->dimensions !== null) {
            $payload['dimensions'] = $this->dimensions;
        }
        if ($this->rangeDays !== null) {
            $payload['rangeDays'] = $this->rangeDays;
        }
        if ($this->comparison !== null) {
            $payload['comparison'] = $this->comparison;
        }
        if ($this->countOnly !== null) {
            $payload['countOnly'] = $this->countOnly;
        }
        if ($this->dashboardKey !== null) {
            $payload['dashboardKey'] = $this->dashboardKey;
        }
        if ($this->filters !== null) {
            $payload['filters'] = array_map(static fn (RequestedFilter $item): array => $item->serialise(), $this->filters);
        }
        if ($this->from !== null) {
            $payload['from'] = $this->from;
        }
        if ($this->maxRows !== null) {
            $payload['maxRows'] = $this->maxRows;
        }
        if ($this->to !== null) {
            $payload['to'] = $this->to;
        }
        if ($this->widgetKey !== null) {
            $payload['widgetKey'] = $this->widgetKey;
        }

        return $payload;
    }
}

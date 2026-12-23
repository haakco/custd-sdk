<?php

declare(strict_types=1);

namespace HaakCo\Custd\Analytics;

/** What AnalyticsEventsQueryRequest offers beside its fields. */
trait AnalyticsEventsQueryRequestHelpers
{
    /** Sources a day or range query may select. A response may name others; see AnalyticsQuerySource. */
    public const SOURCES = [AnalyticsQuerySource::AUTO, AnalyticsQuerySource::DUCKDB];

    /** Refuses what Custd would refuse, before a request is sent. */
    private function assertValid(): void
    {
        if ($this->date === "") {
            throw new \InvalidArgumentException("custd: analytics query requires a date (YYYY-MM-DD)");
        }
        if (count($this->labelFilters ?? []) > Client::MAX_LABEL_FILTERS) {
            throw new \InvalidArgumentException(
                "custd: analytics query accepts at most " . Client::MAX_LABEL_FILTERS
                . " label filters, received " . count($this->labelFilters ?? [])
            );
        }
        if ($this->source !== null && !in_array($this->source, self::SOURCES, true)) {
            throw new \InvalidArgumentException("custd: analytics source must be one of " . implode(", ", self::SOURCES));
        }
    }
}

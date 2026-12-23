<?php

declare(strict_types=1);

namespace HaakCo\Custd\Analytics;

/** What RangeQueryRequest offers beside its fields. */
trait RangeQueryRequestHelpers
{
    private static function parseUtcDay(string $value, string $field): \DateTimeImmutable
    {
        $parsed = \DateTimeImmutable::createFromFormat("!Y-m-d", $value, new \DateTimeZone("UTC"));
        if ($parsed === false || $parsed->format("Y-m-d") !== $value) {
            throw new \InvalidArgumentException("custd: analytics range query {$field} must be YYYY-MM-DD");
        }

        return $parsed;
    }

    /** Refuses what Custd would refuse, before a request is sent. */
    private function assertValid(): void
    {
        $startDay = self::parseUtcDay($this->from, "from");
        $endDay = self::parseUtcDay($this->to, "to");
        if ($endDay < $startDay) {
            throw new \InvalidArgumentException("custd: analytics range query to must not be before from");
        }
        $days = (int) $startDay->diff($endDay)->days + 1;
        if ($days > Client::MAX_RANGE_DAYS) {
            throw new \InvalidArgumentException(
                "custd: analytics range query spans {$days} days, the maximum is " . Client::MAX_RANGE_DAYS
            );
        }
        if ($this->groupBy !== null && $this->groupBy !== Client::RANGE_GROUP_BY) {
            throw new \InvalidArgumentException(
                "custd: analytics range query groupBy must be \"" . Client::RANGE_GROUP_BY . "\""
            );
        }
        if ($this->source !== null && $this->source !== "" && !in_array($this->source, AnalyticsEventsQueryRequest::SOURCES, true)) {
            throw new \InvalidArgumentException(
                "custd: analytics range query source must be one of " . implode(", ", AnalyticsEventsQueryRequest::SOURCES)
            );
        }
        if (count($this->labelFilters ?? []) > Client::MAX_LABEL_FILTERS) {
            throw new \InvalidArgumentException(
                "custd: analytics range query accepts at most " . Client::MAX_LABEL_FILTERS
                . " label filters, received " . count($this->labelFilters ?? [])
            );
        }
    }
}

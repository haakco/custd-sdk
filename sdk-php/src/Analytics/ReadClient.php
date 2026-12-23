<?php

declare(strict_types=1);

namespace HaakCo\Custd\Analytics;

use HaakCo\Custd\Admin\ApiHttp;
use HaakCo\Custd\Analytics\Read\AnalyticsActiveNow;
use HaakCo\Custd\Analytics\Read\AnalyticsDashboardSummary;
use HaakCo\Custd\Analytics\Read\AnalyticsTelemetryEventCount;
use HaakCo\Custd\Analytics\Telemetry\IncidentContext;
use HaakCo\Custd\Analytics\Telemetry\IncidentRequest;
use HaakCo\Custd\Analytics\Telemetry\LogContextRequest;
use HaakCo\Custd\Analytics\Telemetry\LogFilter;
use HaakCo\Custd\Analytics\Telemetry\LogSearchResponse;
use HaakCo\Custd\Analytics\Telemetry\RuntimeHealthQuery;
use HaakCo\Custd\Analytics\Telemetry\RuntimeHealthResponse;
use HaakCo\Custd\Analytics\Telemetry\SavedQuery;
use HaakCo\Custd\Analytics\Telemetry\SavedQueryListResponse;
use HaakCo\Custd\Analytics\Telemetry\SavedQueryRequest;
use HaakCo\Custd\Analytics\Telemetry\ServiceDependencyListResponse;
use HaakCo\Custd\Analytics\Telemetry\TraceDetailResponse;
use HaakCo\Custd\Analytics\Telemetry\TraceFilter;
use HaakCo\Custd\Analytics\Telemetry\TraceSearchResponse;

/**
 * ReadClient reads the tenant's event overview beside the event query: the realtime active-visitor count, the
 * stored-event summary, the per-day event count, and the telemetry traces, logs, service health and saved queries.
 */
final class ReadClient
{
    private const TELEMETRY = '/api/v1/telemetry';

    private readonly ApiHttp $http;

    /** @param string|callable():string $token Bearer token, or a provider run per request. */
    public function __construct(string $baseUrl, string|callable $token, ?callable $transport = null)
    {
        $this->http = new ApiHttp($baseUrl, $token, $transport);
    }

    /**
     * Count the sessions active on one site now; a 503 means realtime counts are unavailable.
     */
    public function activeNow(string $site): AnalyticsActiveNow
    {
        return AnalyticsActiveNow::fromPayload($this->http->object('GET', '/api/v1/analytics/active-now', ['site' => $site], null));
    }

    /**
     * Read the tenant's stored-event overview.
     */
    public function dashboardSummary(): AnalyticsDashboardSummary
    {
        return AnalyticsDashboardSummary::fromPayload($this->http->object('GET', '/api/v1/analytics/dashboard-summary', [], null));
    }

    /**
     * Count the tenant's events on one UTC date (YYYY-MM-DD), optionally of one event type.
     */
    public function telemetryEventCount(string $date, ?string $eventType = null): AnalyticsTelemetryEventCount
    {
        return AnalyticsTelemetryEventCount::fromPayload($this->http->object('GET', '/api/v1/telemetry/event-count', ['date' => $date, 'eventType' => $eventType], null));
    }

    /** Search the tenant's traces. */
    public function searchTelemetryTraces(TraceFilter $filter): TraceSearchResponse
    {
        return TraceSearchResponse::fromPayload($this->http->object('POST', self::TELEMETRY . '/traces/search', [], $filter->serialise()));
    }

    /** Read one trace and its span waterfall. */
    public function telemetryTrace(string $traceId): TraceDetailResponse
    {
        return TraceDetailResponse::fromPayload($this->http->object('GET', self::TELEMETRY . '/traces/' . rawurlencode($traceId)));
    }

    /** Search the tenant's scrubbed logs. */
    public function searchTelemetryLogs(LogFilter $filter): LogSearchResponse
    {
        return LogSearchResponse::fromPayload($this->http->object('POST', self::TELEMETRY . '/logs/search', [], $filter->serialise()));
    }

    /** Read the logs around one anchor time. */
    public function telemetryLogContext(LogContextRequest $request): LogSearchResponse
    {
        return LogSearchResponse::fromPayload($this->http->object('POST', self::TELEMETRY . '/logs/context', [], $request->serialise()));
    }

    /** Read the runtime health of one service route. */
    public function telemetryRuntimeHealth(?RuntimeHealthQuery $query = null): RuntimeHealthResponse
    {
        return RuntimeHealthResponse::fromPayload($this->http->object('GET', self::TELEMETRY . '/health', $query?->toQuery() ?? []));
    }

    /** Read the service dependency edges between two RFC 3339 times; Custd picks its default window without them. */
    public function telemetryDependencies(?string $from = null, ?string $to = null): ServiceDependencyListResponse
    {
        return ServiceDependencyListResponse::fromPayload($this->http->object('GET', self::TELEMETRY . '/dependencies', ['from' => $from, 'to' => $to]));
    }

    /** Correlate the trace, logs, health and dependencies around one incident. */
    public function telemetryIncidentContext(IncidentRequest $request): IncidentContext
    {
        return IncidentContext::fromPayload($this->http->object('POST', self::TELEMETRY . '/incidents', [], $request->serialise()));
    }

    /** List the tenant's saved telemetry queries. */
    public function listTelemetrySavedQueries(): SavedQueryListResponse
    {
        return SavedQueryListResponse::fromPayload($this->http->object('GET', self::TELEMETRY . '/saved-queries'));
    }

    /** Create a saved telemetry query, or replace the one whose id the request carries. */
    public function upsertTelemetrySavedQuery(SavedQueryRequest $request): SavedQuery
    {
        return SavedQuery::fromPayload($this->http->object('POST', self::TELEMETRY . '/saved-queries', [], $request->serialise()));
    }

    /** Delete a saved telemetry query. */
    public function deleteTelemetrySavedQuery(string $queryUuid): void
    {
        $this->http->none('DELETE', self::TELEMETRY . '/saved-queries/' . rawurlencode($queryUuid));
    }
}

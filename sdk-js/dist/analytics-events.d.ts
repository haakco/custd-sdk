import { type ApiRequester, type RequestOptions } from "./request.js";
/** Active now response. */
export type AnalyticsActiveNow = {
    activeNow: number;
    windowSeconds: number;
};
/** Analytics events query request. */
export type AnalyticsEventQueryRequest = {
    /** UTC day, YYYY-MM-DD. */
    date: string;
    /** Restrict to one event type; omitted means every type. */
    eventType?: string;
    /** At most 4 items. */
    labelFilters?: AnalyticsLabelFilter[];
    /** Rows to return, at most 10000; omitted means 1000. */
    limit?: number;
    resource?: string;
    service?: string;
    severity?: string;
    /** Read path; omitted means auto. */
    source?: AnalyticsRequestSource;
    subClient?: string;
};
/** Read path; omitted means auto. */
export type AnalyticsRequestSource = "auto" | "duckdb";
/** Analytics events query response. */
export type AnalyticsEventQueryResponse = {
    /** One object per event: column name to value. The selected columns decide the keys. */
    results: Record<string, unknown>[];
    count: number;
    sources: AnalyticsEventSourceSummary[];
    timing: AnalyticsEventTiming;
};
/** Analytics range query request. */
export type AnalyticsEventRangeQueryRequest = {
    /** First UTC day, YYYY-MM-DD. */
    from: string;
    /** Last UTC day, inclusive, YYYY-MM-DD. */
    to: string;
    /** Restrict to one event type; omitted means every type. */
    eventType?: string;
    /** Bucket size. Only day is supported and it is the default. */
    groupBy?: string;
    /** At most 4 items. */
    labelFilters?: AnalyticsLabelFilter[];
    /** Rows to return, at most 10000; omitted means 1000. */
    limit?: number;
    resource?: string;
    service?: string;
    severity?: string;
    /** Read path; omitted means auto. */
    source?: AnalyticsRequestSource;
    subClient?: string;
};
/** Analytics range query response. */
export type AnalyticsEventRangeQueryResponse = {
    /** One object per event: column name to value. The selected columns decide the keys. */
    rows: Record<string, unknown>[];
    count: number;
    buckets: AnalyticsEventRangeBucket[];
    sources: AnalyticsEventSourceSummary[];
    timing: AnalyticsEventTiming;
};
/** Context window request. */
export type TelemetryLogContextRequest = {
    /** Centre of the window; omitted means now. */
    anchor?: string;
    limit?: number;
    serviceName?: string;
    traceId?: string;
    /** Nanoseconds either side of the anchor; omitted means 2 minutes. */
    window?: number;
};
/** Count response. */
export type AnalyticsEventCount = {
    count: number;
};
/** Dashboard coverage. */
export type AnalyticsDashboardCoverage = {
    firstDay: string;
    lastDay: string;
    loadedDayCount: number;
};
/** Dashboard dogfood. */
export type AnalyticsDashboardDogfood = {
    sources: AnalyticsDashboardDogfoodSource[];
    metrics: AnalyticsDashboardDogfoodMetric[];
};
/** Dashboard dogfood metric. */
export type AnalyticsDashboardDogfoodMetric = {
    sourceSystem: string;
    service: string;
    metricName: string;
    metricKind: string;
    value: number;
    unit: string;
    windowStart: string | null;
    windowEnd: string | null;
    route?: string;
    status?: string;
};
/** Dashboard dogfood source. */
export type AnalyticsDashboardDogfoodSource = {
    sourceSystem: string;
    sourceCompany: string;
    environment: string;
    eventCount: number;
    latestEventAt: string | null;
    latestEventType: string;
    failureCount: number;
    rejectionCount: number;
    status: string;
};
/** Dashboard events. */
export type AnalyticsDashboardEvents = {
    total: number;
    oldestEventAt: string | null;
    latestEventAt: string | null;
    latestReceivedAt: string | null;
    loadedDayCount: number;
};
/** Dashboard loaded day. */
export type AnalyticsDashboardLoadedDay = {
    date: string;
    eventCount: number;
    archiveStatus: string;
    archiveVerifiedAt: string | null;
    queryHref: string;
};
/** Dashboard summary. */
export type AnalyticsDashboardSummary = {
    tenant: AnalyticsDashboardTenant;
    events: AnalyticsDashboardEvents;
    coverage: AnalyticsDashboardCoverage;
    loadedDays: AnalyticsDashboardLoadedDay[];
    dogfood: AnalyticsDashboardDogfood;
    generatedAt: string;
};
/** Dashboard tenant. */
export type AnalyticsDashboardTenant = {
    companySlug: string;
};
/** Envelope list log entry. */
export type TelemetryLogListEnvelope = {
    data: TelemetryLogEntry[];
    count: number;
    hasMore: boolean;
    source: string;
    cursor?: string;
};
/** Envelope list saved query. */
export type TelemetrySavedQueryListEnvelope = {
    data: TelemetrySavedQuery[];
    count: number;
    hasMore: boolean;
    source: string;
    cursor?: string;
};
/** Envelope list service dependency. */
export type TelemetryServiceDependencyListEnvelope = {
    data: TelemetryServiceDependency[];
    count: number;
    hasMore: boolean;
    source: string;
    cursor?: string;
};
/** Envelope list trace summary. */
export type TelemetryTraceListEnvelope = {
    data: TelemetryTraceSummary[];
    count: number;
    hasMore: boolean;
    source: string;
    cursor?: string;
};
/** Envelope runtime health. */
export type TelemetryRuntimeHealthEnvelope = {
    data: TelemetryRuntimeHealth;
    count: number;
    hasMore: boolean;
    source: string;
    cursor?: string;
};
/** Envelope trace detail. */
export type TelemetryTraceDetailEnvelope = {
    data: TelemetryTrace;
    count: number;
    hasMore: boolean;
    source: string;
    cursor?: string;
};
/** Incident context. */
export type TelemetryIncidentContext = {
    anchor: string;
    dependencies?: TelemetryServiceDependency[];
    health?: TelemetryRuntimeHealth;
    logs?: TelemetryLogEntry[];
    nextCalls?: string[];
    /** Sources that are missing or need a caution, and why. */
    sourceNotes?: TelemetrySourceNote[];
    trace?: TelemetryTrace;
};
/** Incident request. */
export type TelemetryIncidentContextRequest = {
    /** Start of the window; omitted means 24 hours before to. */
    from?: string;
    /** Error issue; its trace, site and last-seen time narrow every source. */
    issueUuid?: string;
    route?: string;
    service?: string;
    /** Site; records of another site are never returned. */
    siteUuid?: string;
    /** End of the window; omitted means now, or one hour after the trace or issue. */
    to?: string;
    traceId?: string;
};
/** Label filter. */
export type AnalyticsLabelFilter = {
    key: string;
    value: string;
};
/** Log entry. */
export type TelemetryLogEntry = {
    timestamp: string;
    serviceName: string;
    body: string;
    commitSha?: string;
    environment?: string;
    route?: string;
    severity?: string;
    traceId?: string;
};
/** Log filter. */
export type TelemetryLogSearchRequest = {
    /** Text the log body must contain. */
    contains?: string;
    /** Cursor from the previous page. */
    cursor?: string;
    /** Start of the window; omitted means 24 hours before to. */
    from?: string;
    limit?: number;
    route?: string;
    serviceName?: string;
    severity?: string;
    /** End of the window; omitted means now. */
    to?: string;
    traceId?: string;
};
/** Range bucket. */
export type AnalyticsEventRangeBucket = {
    date: string;
    count: number;
    source: AnalyticsQuerySource;
    complete: boolean;
    queryDurationMs: number;
    message?: string;
    parquetUriCount?: number;
};
/** Range bucket source. */
export type AnalyticsQuerySource = "auto" | "postgres" | "duckdb" | "rollup" | "materialized";
/** Runtime health. */
export type TelemetryRuntimeHealth = {
    serviceName: string;
    openErrors: number;
    errorRate: number;
    p95Ms: number;
    telemetryCoverage: string;
    lastSeenAt?: string;
    route?: string;
};
/** Saved query. */
export type TelemetrySavedQuery = {
    queryUuid: string;
    queryName: string;
    signalKind: string;
    /** The caller's own JSON as saved; empty when none was saved. */
    filter: Record<string, unknown>;
    createdAt: string;
    updatedAt: string;
};
/** Saved query request. */
export type TelemetrySavedQueryUpsertRequest = {
    /** 1 to 120 characters. */
    queryName: string;
    signalKind: TelemetrySavedQueryUpsertRequestSignalKind;
    /** Ignored; the server sets it. */
    createdAt?: string;
    /** Stored and returned unchanged; the caller's own JSON. */
    filter?: Record<string, unknown>;
    /** Query to update; omitted creates a new one. */
    queryUuid?: string;
    /** Ignored; the server sets it. */
    updatedAt?: string;
};
/** Saved query request signal kind. */
export type TelemetrySavedQueryUpsertRequestSignalKind = "traces" | "logs" | "incidents";
/** Service dependency. */
export type TelemetryServiceDependency = {
    callerService: string;
    calleeService: string;
    callKind: string;
    callCount: number;
    errorCount: number;
    p50Ms: number;
    p95Ms: number;
    p99Ms: number;
};
/** Source note. */
export type TelemetrySourceNote = {
    source: TelemetrySourceNoteSource;
    /** A failed source is not evidence of no data. */
    state: TelemetrySourceNoteState;
    reason: string;
};
/** Source note source. */
export type TelemetrySourceNoteSource = "issue" | "trace" | "logs" | "health" | "dependencies";
/** A failed source is not evidence of no data. */
export type TelemetrySourceNoteState = "failed" | "not_found" | "skipped" | "site_unverified";
/** Source summary. */
export type AnalyticsEventSourceSummary = {
    name: AnalyticsQuerySource;
    count: number;
    complete: boolean;
    fresh: boolean;
    queryDurationMs: number;
    freshnessLagMs: number;
    message?: string;
    parquetUriCount?: number;
};
/** Span record. */
export type TelemetrySpan = {
    spanId: string;
    serviceName: string;
    startTime: string;
    durationMs: number;
    dbSqlShape?: string;
    dbSystem?: string;
    httpStatus?: number;
    parentSpanId?: string;
    route?: string;
    statusCode?: string;
};
/** Timing summary. */
export type AnalyticsEventTiming = {
    eventLagP50Ms: number;
    eventLagP95Ms: number;
    eventLagMaxMs: number;
    queryDurationMs: number;
    snapshotAgeMs: number;
    newestEventTimestamp?: string;
    oldestEventTimestamp?: string;
};
/** Trace detail. */
export type TelemetryTrace = {
    summary: TelemetryTraceSummary;
    spans: TelemetrySpan[];
    source: string;
};
/** Trace filter. */
export type TelemetryTraceSearchRequest = {
    /** Cursor from the previous page. */
    cursor?: string;
    errorsOnly?: boolean;
    /** Start of the window; omitted means 24 hours before to. */
    from?: string;
    httpRoute?: string;
    limit?: number;
    minDurationMs?: number;
    serviceName?: string;
    /** End of the window; omitted means now. */
    to?: string;
};
/** Trace summary. */
export type TelemetryTraceSummary = {
    traceId: string;
    serviceName: string;
    durationMs: number;
    spanCount: number;
    errorCount: number;
    startTime: string;
    commitSha?: string;
    httpRoute?: string;
    releaseName?: string;
    siteUuid?: string;
    statusCode?: number;
};
/** What `getTelemetryDependencies` asks for. */
export type TelemetryDependenciesQuery = {
    /** Start of the window; omitted means 24 hours before to. */
    from?: string;
    /** End of the window; omitted means now. */
    to?: string;
};
/** What `eventCount` asks for. */
export type AnalyticsEventCountQuery = {
    /** UTC day to count, YYYY-MM-DD. */
    date: string;
    /** Restrict the count to one event type. */
    eventType?: string;
};
/** What `getTelemetryRuntimeHealth` asks for. */
export type TelemetryRuntimeHealthQuery = {
    /** Service to report on. */
    service?: string;
    /** Route to report on. */
    route?: string;
    /** Hours to look back, 1 to 720; any other value means 24. */
    windowHours?: number;
};
/** Analytics queries and telemetry reads. */
export declare class AnalyticsEventClient {
    private readonly request;
    constructor(request: ApiRequester);
    /**
     * Count active sessions on a site.
     * @param site Tenant-owned site UUID to count active sessions for.
     */
    activeNow(site: string, options?: RequestOptions): Promise<AnalyticsActiveNow>;
    /** Get tenant event dashboard summary. */
    dashboardSummary(options?: RequestOptions): Promise<AnalyticsDashboardSummary>;
    /** Query tenant events. */
    query(body: AnalyticsEventQueryRequest, options?: RequestOptions): Promise<AnalyticsEventQueryResponse>;
    /** Query tenant event range. */
    queryRange(body: AnalyticsEventRangeQueryRequest, options?: RequestOptions): Promise<AnalyticsEventRangeQueryResponse>;
    /** List service dependency edges. */
    getTelemetryDependencies(query?: TelemetryDependenciesQuery, options?: RequestOptions): Promise<TelemetryServiceDependencyListEnvelope>;
    /** Count tenant events for one day. */
    eventCount(query: AnalyticsEventCountQuery, options?: RequestOptions): Promise<AnalyticsEventCount>;
    /** Get route runtime health and coverage. */
    getTelemetryRuntimeHealth(query?: TelemetryRuntimeHealthQuery, options?: RequestOptions): Promise<TelemetryRuntimeHealthEnvelope>;
    /** Get correlated incident context. */
    getTelemetryIncidentContext(body: TelemetryIncidentContextRequest, options?: RequestOptions): Promise<TelemetryIncidentContext>;
    /** Get log context window. */
    getTelemetryLogContext(body: TelemetryLogContextRequest, options?: RequestOptions): Promise<TelemetryLogListEnvelope>;
    /** Search telemetry logs. */
    searchTelemetryLogs(body?: TelemetryLogSearchRequest, options?: RequestOptions): Promise<TelemetryLogListEnvelope>;
    /** Save a telemetry query. */
    upsertTelemetrySavedQuery(body: TelemetrySavedQueryUpsertRequest, options?: RequestOptions): Promise<TelemetrySavedQuery>;
    /** List saved telemetry queries. */
    listTelemetrySavedQueries(options?: RequestOptions): Promise<TelemetrySavedQueryListEnvelope>;
    /** Delete a saved telemetry query. */
    deleteTelemetrySavedQuery(queryUuid: string, options?: RequestOptions): Promise<void>;
    /** Search trace summaries. */
    searchTelemetryTraces(body?: TelemetryTraceSearchRequest, options?: RequestOptions): Promise<TelemetryTraceListEnvelope>;
    /**
     * Get a trace waterfall.
     * @param traceId 32-hex W3C trace ID.
     */
    getTelemetryTrace(traceId: string, options?: RequestOptions): Promise<TelemetryTraceDetailEnvelope>;
}

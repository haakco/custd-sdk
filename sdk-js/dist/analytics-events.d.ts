import { type ApiRequester, type RequestOptions } from "./request.js";
import type { ResourceUsageLive, ResourceUsageRange, ResourceUsageReport, ResourceUsageSpeed, ResourceUsageState } from "./shared-types.js";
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
/** Client system. */
export type TelemetrySystem = {
    id: string;
    kind: TelemetrySystemKind;
    name: string;
    state: ResourceUsageState;
    lastSeenAt: string;
    environment?: string;
    /** Absent until the first metrics are stored. */
    firstSeenAt?: string;
};
/** Client system kind. */
export type TelemetrySystemKind = "host" | "node" | "workload" | "container";
/** Client system live. */
export type TelemetrySystemLive = {
    system: TelemetrySystem;
    usage: ResourceUsageLive;
};
/** Client system usage. */
export type TelemetrySystemUsage = {
    system: TelemetrySystem;
    /** The highest use inside the window. */
    peaks: ResourceUsagePeaks;
    usage: ResourceUsageReport;
    /** Parts over the 50 one answer holds. */
    omittedParts: number;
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
/** Envelope label values. */
export type TelemetryMetricLabelsEnvelope = {
    data: TelemetryMetricLabels;
    count: number;
    hasMore: boolean;
    source: string;
    cursor?: string;
};
/** Envelope list client system. */
export type TelemetrySystemListEnvelope = {
    data: TelemetrySystem[];
    count: number;
    hasMore: boolean;
    source: string;
    cursor?: string;
};
/** Envelope list client system usage. */
export type TelemetrySystemUsageListEnvelope = {
    data: TelemetrySystemUsage[];
    count: number;
    hasMore: boolean;
    source: string;
    cursor?: string;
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
/** Envelope metric list. */
export type TelemetryMetricListEnvelope = {
    data: TelemetryMetricList;
    count: number;
    hasMore: boolean;
    source: string;
    cursor?: string;
};
/** Envelope series query result. */
export type TelemetryMetricSeriesEnvelope = {
    data: TelemetryMetricSeries;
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
    /** One entry for each route, or the worst of a service. */
    health?: TelemetryRuntimeHealth[];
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
/** Label match. */
export type TelemetryMetricLabelMatch = {
    /** At most 128 characters. */
    label: string;
    /** At most 1024 characters. */
    value: string;
};
/** Label values. */
export type TelemetryMetricLabels = {
    metric: string;
    values: string[];
    label?: string;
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
/** Metric info. */
export type TelemetryMetric = {
    name: string;
    /** A counter only grows; a sum did not say if it does. */
    kind: TelemetryMetricKind;
    seriesCount: number;
    /** Moves in steps of five minutes. */
    lastSeenAt: string;
    unit?: string;
};
/** A counter only grows; a sum did not say if it does. */
export type TelemetryMetricKind = "gauge" | "counter" | "delta" | "sum";
/** Metric list. */
export type TelemetryMetricList = {
    metrics: TelemetryMetric[];
    limits: TelemetryMetricLimits;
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
/** Resource usage peaks. */
export type ResourceUsagePeaks = {
    cpuCores?: number;
    memoryBytes?: number;
};
/** Route key. */
export type TelemetryRoute = {
    route: string;
    /** Empty means every method. In an answer UNKNOWN means none was recorded. */
    method?: string;
};
/** Runtime health. */
export type TelemetryRuntimeHealth = {
    serviceName: string;
    telemetryCoverage: TelemetryCoverage;
    serverErrors: number;
    slowRequests: number;
    route: string;
    errorRate?: number;
    lastSeenAt?: string;
    /** Empty means every method. In an answer UNKNOWN means none was recorded. */
    method?: string;
    p95Ms?: number;
    sampledRequests?: number;
    slowSql?: TelemetrySlowSql[];
};
/** Runtime health lookup. */
export type TelemetryRuntimeHealthLookup = {
    /** 1 to 10 items. */
    routes: TelemetryRoute[];
    serviceName?: string;
    /** Hours to look back, 1 to 168; omitted means 24. */
    windowHours?: number;
};
/** Runtime health response. */
export type TelemetryRuntimeHealthResponse = {
    routes: TelemetryRuntimeHealth[];
};
/** Runtime health telemetry coverage. */
export type TelemetryCoverage = "instrumented" | "sampled" | "slow_only" | "no_recent_data" | "uninstrumented";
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
/** Series limits. */
export type TelemetryMetricLimits = {
    /** Series with a point in the last 24 hours. */
    activeSeries: number;
    /** New series over this are refused; known ones go on. */
    maxActiveSeries: number;
    /** Series refused the last time the limit was met. */
    refusedSeries: number;
    /** All points refused by the limit so far. */
    refusedPoints: number;
    /** Points left out because their time was too old or in the future. */
    skippedPoints: number;
    lastRefusedAt?: string;
    lastSkippedAt?: string;
};
/** Series line. */
export type TelemetryMetricLine = {
    labels: Record<string, string>;
    /** How many stored series the line is made of. */
    series: number;
    points: TelemetryMetricPoint[];
};
/** Series point. */
export type TelemetryMetricPoint = {
    time: string;
    value: number;
};
/** Series query. */
export type TelemetryMetricQuery = {
    /** 1 to 256 characters. */
    metric: string;
    /** Omitted: rate for a counter, else avg. */
    aggregate?: TelemetryMetricAggregate;
    /** At most 10 items. */
    filters?: TelemetryMetricLabelMatch[];
    /** Omitted means one hour before to. */
    from?: string;
    /** Labels to split lines by. At most 5 items. */
    groupBy?: string[];
    /** Omitted picks a step that gives about 300 points. At least 0. */
    stepSeconds?: number;
    /** Omitted means now. */
    to?: string;
};
/** Omitted: rate for a counter, else avg. */
export type TelemetryMetricAggregate = "avg" | "min" | "max" | "sum" | "rate" | "last";
/** Series query result. */
export type TelemetryMetricSeries = {
    metric: string;
    kind: TelemetryMetricKind;
    aggregate: TelemetryMetricAggregate;
    start: string;
    end: string;
    stepSeconds: number;
    lines: TelemetryMetricLine[];
    /** Groups over the 50 one answer holds. */
    omittedLines: number;
    unit?: string;
};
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
/** Slow sql shape. */
export type TelemetrySlowSql = {
    shape: string;
    count: number;
    maxMs: number;
    meanMs: number;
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
    codeFunction?: string;
    codeLine?: number;
    codePath?: string;
    commitSha?: string;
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
    /** Only traces of this site. */
    siteUuid?: string;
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
/** What `listTelemetryMetrics` asks for. */
export type TelemetryMetricListQuery = {
    /** Part of a name, in any case. */
    search?: string;
    /** The cursor of the page before. */
    cursor?: string;
    /** 1 to 1000. Default 200. */
    limit?: number;
};
/** What `listTelemetryMetricLabels` asks for. */
export type TelemetryMetricLabelsQuery = {
    /** Metric name. */
    metric: string;
    /** List the values of this label; omitted lists label names. */
    label?: string;
    /** 1 to 1000. Default 200. */
    limit?: number;
};
/** What `listTelemetrySystemUsage` asks for. */
export type TelemetrySystemUsageListQuery = {
    /** Part of a name, in any case. */
    search?: string;
    /** The cursor of the page before. */
    cursor?: string;
    kind?: TelemetrySystemKind;
    /** Value of deployment.environment.name. */
    environment?: string;
    /** 1 to 50. Default 50. */
    limit?: number;
    /** Default 24h. */
    range?: ResourceUsageRange;
};
/** What `listTelemetrySystems` asks for. */
export type TelemetrySystemListQuery = {
    /** Part of a name, in any case. */
    search?: string;
    /** The cursor of the page before. */
    cursor?: string;
    kind?: TelemetrySystemKind;
    /** Value of deployment.environment.name. */
    environment?: string;
    /** 1 to 1000. Default 200. */
    limit?: number;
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
    /** Look up how routes run and how much of that is known. */
    getTelemetryRuntimeHealth(body: TelemetryRuntimeHealthLookup, options?: RequestOptions): Promise<TelemetryRuntimeHealthResponse>;
    /** Get correlated incident context. */
    getTelemetryIncidentContext(body: TelemetryIncidentContextRequest, options?: RequestOptions): Promise<TelemetryIncidentContext>;
    /** Get log context window. */
    getTelemetryLogContext(body: TelemetryLogContextRequest, options?: RequestOptions): Promise<TelemetryLogListEnvelope>;
    /** Search telemetry logs. */
    searchTelemetryLogs(body?: TelemetryLogSearchRequest, options?: RequestOptions): Promise<TelemetryLogListEnvelope>;
    /** List metrics and how many series are stored. */
    listTelemetryMetrics(query?: TelemetryMetricListQuery, options?: RequestOptions): Promise<TelemetryMetricListEnvelope>;
    /** List a metric's labels or one label's values. */
    listTelemetryMetricLabels(query: TelemetryMetricLabelsQuery, options?: RequestOptions): Promise<TelemetryMetricLabelsEnvelope>;
    /** Read one metric over time. */
    queryTelemetryMetric(body: TelemetryMetricQuery, options?: RequestOptions): Promise<TelemetryMetricSeriesEnvelope>;
    /** Save a telemetry query. */
    upsertTelemetrySavedQuery(body: TelemetrySavedQueryUpsertRequest, options?: RequestOptions): Promise<TelemetrySavedQuery>;
    /** List saved telemetry queries. */
    listTelemetrySavedQueries(options?: RequestOptions): Promise<TelemetrySavedQueryListEnvelope>;
    /** Delete a saved telemetry query. */
    deleteTelemetrySavedQuery(queryUuid: string, options?: RequestOptions): Promise<void>;
    /** Report up to 50 systems' usage with peaks, in steps of an hour or more. */
    listTelemetrySystemUsage(query?: TelemetrySystemUsageListQuery, options?: RequestOptions): Promise<TelemetrySystemUsageListEnvelope>;
    /** List the systems that send metrics. */
    listTelemetrySystems(query?: TelemetrySystemListQuery, options?: RequestOptions): Promise<TelemetrySystemListEnvelope>;
    /**
     * Read one system's newest resource usage.
     * @param speed About every 10, 15 or 30 seconds. Default standard.
     */
    getTelemetrySystemLive(systemId: string, speed?: ResourceUsageSpeed, options?: RequestOptions): Promise<TelemetrySystemLive>;
    /**
     * Report one system's resource usage.
     * @param range Default 24h.
     */
    getTelemetrySystemUsage(systemId: string, range?: ResourceUsageRange, options?: RequestOptions): Promise<TelemetrySystemUsage>;
    /** Search trace summaries. */
    searchTelemetryTraces(body?: TelemetryTraceSearchRequest, options?: RequestOptions): Promise<TelemetryTraceListEnvelope>;
    /**
     * Get a trace waterfall.
     * @param traceId 32-hex W3C trace ID.
     */
    getTelemetryTrace(traceId: string, options?: RequestOptions): Promise<TelemetryTraceDetailEnvelope>;
}

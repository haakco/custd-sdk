import type { AnalyticsActiveNow, AnalyticsDashboardSummary, AnalyticsEventCount, AnalyticsEventCountQuery } from "./analytics-reads.js";
import { type TelemetryDependenciesQuery, type TelemetryEnvelope, type TelemetryIncidentContext, type TelemetryIncidentContextRequest, type TelemetryLogContextRequest, type TelemetryLogEntry, type TelemetryLogSearchRequest, type TelemetryRuntimeHealth, type TelemetryRuntimeHealthQuery, type TelemetrySavedQuery, type TelemetrySavedQueryUpsertRequest, type TelemetryServiceDependency, type TelemetryTrace, type TelemetryTraceSearchRequest, type TelemetryTraceSummary } from "./analytics-telemetry.js";
import type { RequestOptions } from "./index.js";
/** Sources the server may answer a query from. */
export type AnalyticsQuerySource = "auto" | "postgres" | "duckdb" | "rollup" | "materialized";
/**
 * Sources the range query accepts. The range API accepts only omitted, empty,
 * `auto`, or `duckdb`; the single-day query's retired `postgres`, `rollup`, and
 * `materialized` sources are not part of the range contract. An empty string is
 * accepted as the default and normalized to an omitted `source`.
 */
export type AnalyticsRangeQuerySource = "" | "auto" | "duckdb";
/**
 * One exact tenant-vocabulary key/value filter.
 *
 * The server accepts at most ANALYTICS_MAX_LABEL_FILTERS of these; more is a request
 * error, so the client rejects the overflow before it leaves the process.
 */
export type AnalyticsLabelFilter = {
    key: string;
    value: string;
};
export type AnalyticsEventQueryRequest = {
    /** UTC day to query, formatted YYYY-MM-DD. The server requires this. */
    date: string;
    /** Exact event-type slug to match. */
    eventType?: string;
    /** Maximum rows to return. The server clamps this and reports the applied count. */
    limit?: number;
    source?: AnalyticsQuerySource;
    labelFilters?: AnalyticsLabelFilter[];
    /**
     * Optional promoted log-dimension filters. Each is an exact equality match
     * against the matching typed column (max 256 bytes server-side); an empty
     * value is omitted so an unset filter never narrows the query.
     */
    severity?: string;
    service?: string;
    subClient?: string;
    resource?: string;
};
/**
 * One tenant event.
 *
 * The wire shape is an extensible column bag, but the canonical event payload is always
 * a JSON object. Custd normalises its internal Parquet representation at the API boundary
 * so consumers never need to parse an escaped JSON string.
 */
export type AnalyticsEventRow = {
    payload?: Record<string, unknown>;
    [column: string]: unknown;
};
/**
 * How one source contributed to a query.
 *
 * `complete` and `fresh` are the server's own assessment of whether that source answered
 * the whole request and whether its data sat inside the freshness window. They are the
 * authority for how far a result may be trusted, so they are surfaced unchanged; the
 * client must not substitute its own confidence heuristic.
 */
export type AnalyticsEventSourceSummary = {
    name: AnalyticsQuerySource;
    count: number;
    parquetUriCount?: number;
    complete: boolean;
    fresh: boolean;
    queryDurationMs: number;
    freshnessLagMs: number;
    message?: string;
};
/** Server-measured lag and coverage for a query. */
export type AnalyticsEventTiming = {
    eventLagP50Ms: number;
    eventLagP95Ms: number;
    eventLagMaxMs: number;
    queryDurationMs: number;
    oldestEventTimestamp?: string;
    newestEventTimestamp?: string;
    snapshotAgeMs: number;
};
export type AnalyticsEventQueryResponse = {
    results: AnalyticsEventRow[];
    count: number;
    sources: AnalyticsEventSourceSummary[];
    timing: AnalyticsEventTiming;
};
/** The longest inclusive range the service accepts, in days. */
export declare const ANALYTICS_MAX_RANGE_DAYS = 120;
/** The only bucket granularity the service supports today. */
export declare const ANALYTICS_RANGE_GROUP_BY = "day";
export type AnalyticsEventRangeQueryRequest = {
    /** Inclusive range start, formatted YYYY-MM-DD. The server requires this. */
    from: string;
    /** Inclusive range end, formatted YYYY-MM-DD. The server requires this. */
    to: string;
    /** Exact event-type slug to match. */
    eventType?: string;
    /** Maximum rows across the whole range. The server clamps this and reports the applied count. */
    limit?: number;
    /** Query source. Omitted, `auto`, or `duckdb` only. */
    source?: AnalyticsRangeQuerySource;
    /** Bucket granularity. Omit, or set to {@link ANALYTICS_RANGE_GROUP_BY}. */
    groupBy?: typeof ANALYTICS_RANGE_GROUP_BY;
    labelFilters?: AnalyticsLabelFilter[];
    /**
     * Optional promoted log-dimension filters, shared with the single-day query.
     * Each filters exactly like the day query it summarizes; an empty value is
     * omitted from the wire.
     */
    severity?: string;
    service?: string;
    subClient?: string;
    resource?: string;
};
/**
 * One day's coverage inside a range query.
 *
 * `complete` is the server's own assessment of whether that day's source answered the
 * whole request, so it is surfaced unchanged; the client must not substitute its own
 * confidence heuristic.
 */
export type AnalyticsEventRangeBucket = {
    date: string;
    count: number;
    source: AnalyticsQuerySource;
    complete: boolean;
    queryDurationMs: number;
    parquetUriCount?: number;
    message?: string;
};
export type AnalyticsEventRangeQueryResponse = {
    rows: AnalyticsEventRow[];
    count: number;
    buckets: AnalyticsEventRangeBucket[];
    sources: AnalyticsEventSourceSummary[];
    timing: AnalyticsEventTiming;
};
/** The server accepts at most this many label filters on one query. */
export declare const ANALYTICS_MAX_LABEL_FILTERS = 4;
type AnalyticsRequester = <T>(method: string, path: string, body?: unknown, options?: RequestOptions) => Promise<T>;
export declare class AnalyticsEventClient {
    private readonly request;
    constructor(request: AnalyticsRequester);
    /**
     * Query this tenant's own events.
     *
     * Only the documented public fields are serialised. The service also accepts an
     * internal `anonymousId` exact-subject predicate and a `countOnly` flag, but both are
     * deliberately absent from its public JSON contract, so this client must not transmit
     * them even when a caller passes extra properties.
     */
    query(request: AnalyticsEventQueryRequest, options?: RequestOptions): Promise<AnalyticsEventQueryResponse>;
    /**
     * Query this tenant's own events across an inclusive date range.
     *
     * Only the documented public fields are serialised. As with {@link query}, the internal
     * `anonymousId` predicate and `countOnly` flag are absent from the service's public JSON
     * contract and cannot be transmitted by a caller passing extra properties.
     */
    queryRange(request: AnalyticsEventRangeQueryRequest, options?: RequestOptions): Promise<AnalyticsEventRangeQueryResponse>;
    /** Counts the sessions active on one site now. A 503 means realtime counts are unavailable: hide them. */
    activeNow(siteUuid: string, options?: RequestOptions): Promise<AnalyticsActiveNow>;
    /** Returns the tenant's stored-event overview. */
    dashboardSummary(options?: RequestOptions): Promise<AnalyticsDashboardSummary>;
    /** Counts the tenant's events on one UTC day, optionally of one event type. */
    eventCount(query: AnalyticsEventCountQuery, options?: RequestOptions): Promise<AnalyticsEventCount>;
    /** Finds the tenant's traces. */
    searchTelemetryTraces(request?: TelemetryTraceSearchRequest, options?: RequestOptions): Promise<TelemetryEnvelope<TelemetryTraceSummary[]>>;
    /** Reads one trace's spans by its 32-hex W3C trace ID. */
    getTelemetryTrace(traceId: string, options?: RequestOptions): Promise<TelemetryEnvelope<TelemetryTrace>>;
    /** Finds the tenant's telemetry logs. */
    searchTelemetryLogs(request?: TelemetryLogSearchRequest, options?: RequestOptions): Promise<TelemetryEnvelope<TelemetryLogEntry[]>>;
    /** Reads the logs on both sides of one moment. */
    getTelemetryLogContext(request: TelemetryLogContextRequest, options?: RequestOptions): Promise<TelemetryEnvelope<TelemetryLogEntry[]>>;
    /** Reads which services call which, with call counts and latency. */
    getTelemetryDependencies(query?: TelemetryDependenciesQuery, options?: RequestOptions): Promise<TelemetryEnvelope<TelemetryServiceDependency[]>>;
    /** Reads one service's or route's error rate, latency and telemetry coverage. */
    getTelemetryRuntimeHealth(query?: TelemetryRuntimeHealthQuery, options?: RequestOptions): Promise<TelemetryEnvelope<TelemetryRuntimeHealth>>;
    /** Joins the trace, logs, health and dependencies around one incident anchor. */
    getTelemetryIncidentContext(request: TelemetryIncidentContextRequest, options?: RequestOptions): Promise<TelemetryIncidentContext>;
    listTelemetrySavedQueries(options?: RequestOptions): Promise<TelemetryEnvelope<TelemetrySavedQuery[]>>;
    /** Creates a saved query, or replaces the one `queryUuid` names. */
    upsertTelemetrySavedQuery(request: TelemetrySavedQueryUpsertRequest, options?: RequestOptions): Promise<TelemetrySavedQuery>;
    deleteTelemetrySavedQuery(queryUuid: string, options?: RequestOptions): Promise<void>;
}
export {};

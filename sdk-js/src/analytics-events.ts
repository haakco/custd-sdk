// AnalyticsEventClient owns the tenant event query: POST /api/v1/analytics/query.
//
// It reads a tenant's own ingested events, including payloads, behind the dedicated
// `events.read` scope. Effective-tenant authority is enforced server-side, so the caller
// never supplies a tenant slug — the credential already names the tenant.

import type {
  AnalyticsActiveNow,
  AnalyticsDashboardDogfoodMetric,
  AnalyticsDashboardDogfoodSource,
  AnalyticsDashboardLoadedDay,
  AnalyticsDashboardSummary,
  AnalyticsEventCount,
  AnalyticsEventCountQuery,
} from "./analytics-reads.js";
import {
  incidentWire,
  logContextWire,
  logFilterWire,
  type TelemetryDependenciesQuery,
  type TelemetryEnvelope,
  type TelemetryIncidentContext,
  type TelemetryIncidentContextRequest,
  type TelemetryLogContextRequest,
  type TelemetryLogEntry,
  type TelemetryLogSearchRequest,
  type TelemetryRuntimeHealth,
  type TelemetryRuntimeHealthQuery,
  type TelemetrySavedQuery,
  type TelemetrySavedQueryUpsertRequest,
  type TelemetryServiceDependency,
  type TelemetryTrace,
  type TelemetryTraceSearchRequest,
  type TelemetryTraceSummary,
  telemetryPath,
  traceFilterWire,
} from "./analytics-telemetry.js";
import type { RequestOptions } from "./index.js";
import {
  optionalInteger,
  optionalRecord,
  optionalString,
  requireBoolean,
  requireInteger,
  requireObjectList,
  requireRecord,
  requireString,
} from "./response-validation.js";

/** Sources the server may answer a query from. */
export type AnalyticsQuerySource = "auto" | "postgres" | "duckdb" | "rollup" | "materialized";

/**
 * Sources the range query accepts. The range API accepts only omitted, empty,
 * `auto`, or `duckdb`; the single-day query's retired `postgres`, `rollup`, and
 * `materialized` sources are not part of the range contract. An empty string is
 * accepted as the default and normalized to an omitted `source`.
 */
export type AnalyticsRangeQuerySource = "" | "auto" | "duckdb";

const ANALYTICS_RANGE_QUERY_SOURCES: readonly AnalyticsRangeQuerySource[] = ["", "auto", "duckdb"];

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
export const ANALYTICS_MAX_RANGE_DAYS = 120;

/** The only bucket granularity the service supports today. */
export const ANALYTICS_RANGE_GROUP_BY = "day";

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
export const ANALYTICS_MAX_LABEL_FILTERS = 4;

type AnalyticsRequester = <T>(method: string, path: string, body?: unknown, options?: RequestOptions) => Promise<T>;

export class AnalyticsEventClient {
  constructor(private readonly request: AnalyticsRequester) {}

  /**
   * Query this tenant's own events.
   *
   * Only the documented public fields are serialised. The service also accepts an
   * internal `anonymousId` exact-subject predicate and a `countOnly` flag, but both are
   * deliberately absent from its public JSON contract, so this client must not transmit
   * them even when a caller passes extra properties.
   */
  query(request: AnalyticsEventQueryRequest, options?: RequestOptions): Promise<AnalyticsEventQueryResponse> {
    const labelFilters = request.labelFilters ?? [];
    if (labelFilters.length > ANALYTICS_MAX_LABEL_FILTERS) {
      return Promise.reject(
        new RangeError(
          `custd: analytics query accepts at most ${ANALYTICS_MAX_LABEL_FILTERS} label filters, received ${labelFilters.length}`,
        ),
      );
    }

    const body: Record<string, unknown> = { date: request.date };
    if (request.eventType !== undefined) {
      body.eventType = request.eventType;
    }
    if (request.limit !== undefined) {
      body.limit = request.limit;
    }
    if (request.source !== undefined) {
      body.source = request.source;
    }
    if (labelFilters.length > 0) {
      body.labelFilters = labelFilters;
    }
    appendLogDimensionFilters(body, request);

    return this.request("POST", "/analytics/query", body, options);
  }

  /**
   * Query this tenant's own events across an inclusive date range.
   *
   * Only the documented public fields are serialised. As with {@link query}, the internal
   * `anonymousId` predicate and `countOnly` flag are absent from the service's public JSON
   * contract and cannot be transmitted by a caller passing extra properties.
   */
  async queryRange(
    request: AnalyticsEventRangeQueryRequest,
    options?: RequestOptions,
  ): Promise<AnalyticsEventRangeQueryResponse> {
    const labelFilters = request.labelFilters ?? [];
    if (labelFilters.length > ANALYTICS_MAX_LABEL_FILTERS) {
      throw new RangeError(
        `custd: analytics range query accepts at most ${ANALYTICS_MAX_LABEL_FILTERS} label filters, received ${labelFilters.length}`,
      );
    }
    if (request.groupBy !== undefined && request.groupBy !== ANALYTICS_RANGE_GROUP_BY) {
      throw new RangeError(`custd: analytics range query groupBy must be "${ANALYTICS_RANGE_GROUP_BY}"`);
    }
    if (request.source !== undefined && !ANALYTICS_RANGE_QUERY_SOURCES.includes(request.source)) {
      throw new RangeError(
        `custd: analytics range query source must be one of ${ANALYTICS_RANGE_QUERY_SOURCES.filter((value) => value !== "").join(", ")}`,
      );
    }
    assertRangeWithinLimit(request.from, request.to);

    const body: Record<string, unknown> = { from: request.from, to: request.to };
    if (request.eventType !== undefined) {
      body.eventType = request.eventType;
    }
    if (request.limit !== undefined) {
      body.limit = request.limit;
    }
    if (request.source !== undefined && request.source !== "") {
      body.source = request.source;
    }
    if (request.groupBy !== undefined) {
      body.groupBy = request.groupBy;
    }
    if (labelFilters.length > 0) {
      body.labelFilters = labelFilters;
    }
    appendLogDimensionFilters(body, request);

    const value = await this.request<unknown>("POST", "/analytics/query-range", body, options);
    return assertRangeQueryResponse(value);
  }

  /** Counts the sessions active on one site now. A 503 means realtime counts are unavailable: hide them. */
  activeNow(siteUuid: string, options?: RequestOptions): Promise<AnalyticsActiveNow> {
    if (siteUuid.trim() === "") return Promise.reject(new Error("custd: active-now requires a site"));
    return this.request("GET", `/analytics/active-now?${new URLSearchParams({ site: siteUuid })}`, undefined, options);
  }

  /** Returns the tenant's stored-event overview. */
  async dashboardSummary(options?: RequestOptions): Promise<AnalyticsDashboardSummary> {
    const wire = await this.request<AnalyticsDashboardSummaryWire>(
      "GET",
      "/analytics/dashboard-summary",
      undefined,
      options,
    );
    return decodeAnalyticsDashboardSummary(wire);
  }

  /** Counts the tenant's events on one UTC day, optionally of one event type. */
  eventCount(query: AnalyticsEventCountQuery, options?: RequestOptions): Promise<AnalyticsEventCount> {
    if (query.date.trim() === "") return Promise.reject(new Error("custd: event count requires a date"));
    const params = new URLSearchParams({ date: query.date });
    if (query.eventType) params.set("eventType", query.eventType);
    return this.request("GET", `/telemetry/event-count?${params}`, undefined, options);
  }

  /** Finds the tenant's traces. */
  searchTelemetryTraces(
    request: TelemetryTraceSearchRequest = {},
    options?: RequestOptions,
  ): Promise<TelemetryEnvelope<TelemetryTraceSummary[]>> {
    return this.request("POST", "/telemetry/traces/search", traceFilterWire(request), options);
  }

  /** Reads one trace's spans by its 32-hex W3C trace ID. */
  async getTelemetryTrace(traceId: string, options?: RequestOptions): Promise<TelemetryEnvelope<TelemetryTrace>> {
    const trace = traceId.trim();
    if (!trace) throw new Error("custd: telemetry trace requires a trace ID");
    return this.request("GET", `/telemetry/traces/${encodeURIComponent(trace)}`, undefined, options);
  }

  /** Finds the tenant's telemetry logs. */
  searchTelemetryLogs(
    request: TelemetryLogSearchRequest = {},
    options?: RequestOptions,
  ): Promise<TelemetryEnvelope<TelemetryLogEntry[]>> {
    return this.request("POST", "/telemetry/logs/search", logFilterWire(request), options);
  }

  /** Reads the logs on both sides of one moment. */
  getTelemetryLogContext(
    request: TelemetryLogContextRequest,
    options?: RequestOptions,
  ): Promise<TelemetryEnvelope<TelemetryLogEntry[]>> {
    return this.request("POST", "/telemetry/logs/context", logContextWire(request), options);
  }

  /** Reads which services call which, with call counts and latency. */
  getTelemetryDependencies(
    query: TelemetryDependenciesQuery = {},
    options?: RequestOptions,
  ): Promise<TelemetryEnvelope<TelemetryServiceDependency[]>> {
    return this.request("GET", telemetryPath("dependencies", query), undefined, options);
  }

  /** Reads one service's or route's error rate, latency and telemetry coverage. */
  getTelemetryRuntimeHealth(
    query: TelemetryRuntimeHealthQuery = {},
    options?: RequestOptions,
  ): Promise<TelemetryEnvelope<TelemetryRuntimeHealth>> {
    return this.request("GET", telemetryPath("health", query), undefined, options);
  }

  /** Joins the trace, logs, health and dependencies around one incident anchor. */
  getTelemetryIncidentContext(
    request: TelemetryIncidentContextRequest,
    options?: RequestOptions,
  ): Promise<TelemetryIncidentContext> {
    return this.request("POST", "/telemetry/incidents", incidentWire(request), options);
  }

  listTelemetrySavedQueries(options?: RequestOptions): Promise<TelemetryEnvelope<TelemetrySavedQuery[]>> {
    return this.request("GET", "/telemetry/saved-queries", undefined, options);
  }

  /** Creates a saved query, or replaces the one `queryUuid` names. */
  upsertTelemetrySavedQuery(
    request: TelemetrySavedQueryUpsertRequest,
    options?: RequestOptions,
  ): Promise<TelemetrySavedQuery> {
    return this.request("POST", "/telemetry/saved-queries", request, options);
  }

  async deleteTelemetrySavedQuery(queryUuid: string, options?: RequestOptions): Promise<void> {
    const query = queryUuid.trim();
    if (!query) throw new Error("custd: telemetry saved query requires a query UUID");
    await this.request<null>("DELETE", `/telemetry/saved-queries/${encodeURIComponent(query)}`, undefined, options);
  }
}

// appendLogDimensionFilters copies the promoted log-dimension filters onto the
// body, omitting each unset or empty one so it never narrows the query. It is
// shared by the day and range queries, which carry the same filter set.
function appendLogDimensionFilters(
  body: Record<string, unknown>,
  request: { severity?: string; service?: string; subClient?: string; resource?: string },
): void {
  if (request.severity) {
    body.severity = request.severity;
  }
  if (request.service) {
    body.service = request.service;
  }
  if (request.subClient) {
    body.subClient = request.subClient;
  }
  if (request.resource) {
    body.resource = request.resource;
  }
}

/** Reject locally what the service would reject anyway, so it never costs a round trip. */
function assertRangeWithinLimit(from: string, to: string): void {
  const fromMs = parseUTCDay(from, "from");
  const toMs = parseUTCDay(to, "to");
  if (toMs < fromMs) {
    throw new RangeError("custd: analytics range query to must not be before from");
  }
  const days = Math.round((toMs - fromMs) / 86_400_000) + 1;
  if (days > ANALYTICS_MAX_RANGE_DAYS) {
    throw new RangeError(`custd: analytics range query spans ${days} days, the maximum is ${ANALYTICS_MAX_RANGE_DAYS}`);
  }
}

function parseUTCDay(value: string, field: string): number {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (match === null) {
    throw new RangeError(`custd: analytics range query ${field} must be YYYY-MM-DD`);
  }
  const ms = Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  if (new Date(ms).toISOString().slice(0, 10) !== value) {
    throw new RangeError(`custd: analytics range query ${field} must be YYYY-MM-DD`);
  }
  return ms;
}

// assertRangeQueryResponse validates the named range response DTO. The service
// emits every required field, so a truncated or wrongly shaped body fails here
// instead of surfacing as a zero-valued result.
function assertRangeQueryResponse(value: unknown): AnalyticsEventRangeQueryResponse {
  const context = "analytics range response";
  const response = requireRecord(value, context);
  for (const [index, row] of requireObjectList(response, "rows", context).entries()) {
    // A row is an open column bag, but `payload` is a declared object field, so
    // a present null or array fails instead of being passed through.
    optionalRecord(row, "payload", `${context} rows[${index}]`);
  }
  requireInteger(response, "count", context);
  for (const [index, bucket] of requireObjectList(response, "buckets", context).entries()) {
    const bucketContext = `${context} buckets[${index}]`;
    requireString(bucket, "date", bucketContext);
    requireInteger(bucket, "count", bucketContext);
    requireString(bucket, "source", bucketContext);
    requireBoolean(bucket, "complete", bucketContext);
    requireInteger(bucket, "queryDurationMs", bucketContext);
    optionalInteger(bucket, "parquetUriCount", bucketContext);
    optionalString(bucket, "message", bucketContext);
  }
  for (const [index, source] of requireObjectList(response, "sources", context).entries()) {
    const sourceContext = `${context} sources[${index}]`;
    requireString(source, "name", sourceContext);
    requireInteger(source, "count", sourceContext);
    requireBoolean(source, "complete", sourceContext);
    requireBoolean(source, "fresh", sourceContext);
    requireInteger(source, "queryDurationMs", sourceContext);
    requireInteger(source, "freshnessLagMs", sourceContext);
    optionalInteger(source, "parquetUriCount", sourceContext);
    optionalString(source, "message", sourceContext);
  }
  const timing = requireRecord(response.timing, `${context} timing`);
  requireInteger(timing, "eventLagP50Ms", `${context} timing`);
  requireInteger(timing, "eventLagP95Ms", `${context} timing`);
  requireInteger(timing, "eventLagMaxMs", `${context} timing`);
  requireInteger(timing, "queryDurationMs", `${context} timing`);
  requireInteger(timing, "snapshotAgeMs", `${context} timing`);
  optionalString(timing, "oldestEventTimestamp", `${context} timing`);
  optionalString(timing, "newestEventTimestamp", `${context} timing`);
  return response as unknown as AnalyticsEventRangeQueryResponse;
}

type AnalyticsDashboardSummaryWire = Omit<AnalyticsDashboardSummary, "loadedDays" | "dogfood"> & {
  loadedDays: AnalyticsDashboardLoadedDay[] | null;
  dogfood: {
    sources: AnalyticsDashboardDogfoodSource[] | null;
    metrics: AnalyticsDashboardDogfoodMetric[] | null;
  } | null;
};

/** Decodes a dashboard summary, turning JSON null lists into empty ones. */
function decodeAnalyticsDashboardSummary(wire: AnalyticsDashboardSummaryWire): AnalyticsDashboardSummary {
  return {
    ...wire,
    loadedDays: wire.loadedDays ?? [],
    dogfood: { sources: wire.dogfood?.sources ?? [], metrics: wire.dogfood?.metrics ?? [] },
  };
}

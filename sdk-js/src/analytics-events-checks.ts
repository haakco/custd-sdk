import type {
  AnalyticsEventQueryRequest,
  AnalyticsEventRangeQueryRequest,
  AnalyticsEventRangeQueryResponse,
  AnalyticsRequestSource,
} from "./analytics-events.js";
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

/** The longest inclusive range the service accepts, in days. */
export const ANALYTICS_MAX_RANGE_DAYS = 120;

/** The only bucket granularity the service supports today. */
export const ANALYTICS_RANGE_GROUP_BY = "day";

/** The server accepts at most this many label filters on one query. */
export const ANALYTICS_MAX_LABEL_FILTERS = 4;

const requestSources: readonly string[] = ["auto", "duckdb"] satisfies AnalyticsRequestSource[];

/** Refuses a query the service would refuse, and sends its documented fields only. */
export function assertAnalyticsQuery(query: AnalyticsEventQueryRequest): AnalyticsEventQueryRequest {
  return { date: query.date, ...sharedFields(query, "query") };
}

/** Refuses a range query the service would refuse, and sends its documented fields only. */
export function assertAnalyticsRangeQuery(query: AnalyticsEventRangeQueryRequest): AnalyticsEventRangeQueryRequest {
  if (query.groupBy !== undefined && query.groupBy !== ANALYTICS_RANGE_GROUP_BY) {
    throw new RangeError(`custd: analytics range query groupBy must be "${ANALYTICS_RANGE_GROUP_BY}"`);
  }
  assertRangeWithinLimit(query.from, query.to);
  return { from: query.from, to: query.to, groupBy: query.groupBy, ...sharedFields(query, "range query") };
}

// The service also accepts an internal exact-subject predicate and a count-only flag, which are not part of its public
// contract. Naming every field keeps them off the wire when a caller passes extra properties. An empty filter is left out.
function sharedFields(query: Omit<AnalyticsEventQueryRequest, "date">, name: string) {
  const labelFilters = query.labelFilters ?? [];
  if (labelFilters.length > ANALYTICS_MAX_LABEL_FILTERS) {
    throw new RangeError(
      `custd: analytics ${name} accepts at most ${ANALYTICS_MAX_LABEL_FILTERS} label filters, received ${labelFilters.length}`,
    );
  }
  if (query.source && !requestSources.includes(query.source)) {
    throw new RangeError(`custd: analytics query source must be one of ${requestSources.join(", ")}`);
  }
  return {
    eventType: query.eventType,
    limit: query.limit,
    source: query.source || undefined,
    labelFilters: labelFilters.length > 0 ? labelFilters : undefined,
    severity: query.severity || undefined,
    service: query.service || undefined,
    subClient: query.subClient || undefined,
    resource: query.resource || undefined,
  };
}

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
export function assertRangeQueryResponse(value: unknown): AnalyticsEventRangeQueryResponse {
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

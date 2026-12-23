import type { AnalyticsEventQueryRequest, AnalyticsEventRangeQueryRequest, AnalyticsEventRangeQueryResponse } from "./analytics-events.js";
/** The longest inclusive range the service accepts, in days. */
export declare const ANALYTICS_MAX_RANGE_DAYS = 120;
/** The only bucket granularity the service supports today. */
export declare const ANALYTICS_RANGE_GROUP_BY = "day";
/** The server accepts at most this many label filters on one query. */
export declare const ANALYTICS_MAX_LABEL_FILTERS = 4;
/** Refuses a query the service would refuse, and sends its documented fields only. */
export declare function assertAnalyticsQuery(query: AnalyticsEventQueryRequest): AnalyticsEventQueryRequest;
/** Refuses a range query the service would refuse, and sends its documented fields only. */
export declare function assertAnalyticsRangeQuery(query: AnalyticsEventRangeQueryRequest): AnalyticsEventRangeQueryRequest;
export declare function assertRangeQueryResponse(value: unknown): AnalyticsEventRangeQueryResponse;

import type { EventEnvelope } from "./event-envelope.js";
export declare const HTTP_ENDPOINT_TIMING_EVENT_TYPE_SLUG = "http-endpoint-timing";
export declare const HTTP_ENDPOINT_TIMING_SCHEMA_VERSION = "1.0.0";
export declare const HTTP_ENDPOINT_TIMING_MAX_SERVICE_LENGTH = 100;
export declare const HTTP_ENDPOINT_TIMING_MAX_ROUTE_LENGTH = 256;
export declare const HTTP_ENDPOINT_TIMING_MAX_OCCURRED_AT_LENGTH = 40;
export declare const HTTP_ENDPOINT_TIMING_METHODS: readonly ["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"];
export type HttpEndpointTimingMethod = (typeof HTTP_ENDPOINT_TIMING_METHODS)[number];
export declare const HTTP_ENDPOINT_TIMING_STATUS_CLASSES: readonly ["1xx", "2xx", "3xx", "4xx", "5xx", "other"];
export type HttpEndpointTimingStatusClass = (typeof HTTP_ENDPOINT_TIMING_STATUS_CLASSES)[number];
export type HttpEndpointTimingInput = {
    /** Leave it out: Custd uses the credential's own company. A different company is refused. */
    companySlug?: string;
    environment?: string;
    service: string;
    method: string;
    route: string;
    statusCode?: number;
    statusClass?: string;
    durationMs: number;
    dbQueries?: number;
    dbDurationMs?: number;
    slowestQueryMs?: number;
    occurredAt?: string;
};
export type HttpEndpointTimingPayload = {
    service: string;
    method: HttpEndpointTimingMethod;
    route: string;
    statusClass: HttpEndpointTimingStatusClass;
    durationMs: number;
    dbQueries?: number;
    dbDurationMs?: number;
    slowestQueryMs?: number;
    occurredAt?: string;
};
export type EndpointTimingTrackClient = {
    track(event: EventEnvelope): Promise<unknown>;
};
export type EndpointTimingMiddlewareRequest = {
    method?: string;
    route?: {
        path?: string;
    };
};
export type EndpointTimingMiddlewareResponse = {
    statusCode?: number;
    once?: (event: "finish" | "close", listener: () => void) => unknown;
    on?: (event: "finish" | "close", listener: () => void) => unknown;
};
export type CreateEndpointTimingMiddlewareOptions = {
    client: EndpointTimingTrackClient;
    /** Leave it out: Custd uses the credential's own company. A different company is refused. */
    companySlug?: string;
    environment?: string;
    service: string;
    getRoute?: (req: EndpointTimingMiddlewareRequest & Record<string, unknown>) => string | undefined;
    getDbMetrics?: (req: EndpointTimingMiddlewareRequest & Record<string, unknown>) => {
        dbQueries?: number;
        dbDurationMs?: number;
        slowestQueryMs?: number;
    } | undefined;
    onError?: (error: unknown) => void;
};
export declare function statusClassFromHttpStatus(statusCode: number): HttpEndpointTimingStatusClass;
export declare function sanitizeEndpointTimingRoute(route: string): string;
export declare function createHttpEndpointTimingEvent(input: HttpEndpointTimingInput): EventEnvelope;
/**
 * Node/Express-compatible middleware that records bounded server-side endpoint timing.
 * Fails open: missing route templates or tracking errors never block or fail the HTTP response.
 */
export declare function createEndpointTimingMiddleware(options: CreateEndpointTimingMiddlewareOptions): (req: EndpointTimingMiddlewareRequest & Record<string, unknown>, res: EndpointTimingMiddlewareResponse, next: () => void) => void;

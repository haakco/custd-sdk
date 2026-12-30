import type { EventEnvelope } from "./event-envelope.js";

export const HTTP_ENDPOINT_TIMING_EVENT_TYPE_SLUG = "http-endpoint-timing";
export const HTTP_ENDPOINT_TIMING_SCHEMA_VERSION = "1.0.0";
export const HTTP_ENDPOINT_TIMING_MAX_SERVICE_LENGTH = 100;
export const HTTP_ENDPOINT_TIMING_MAX_ROUTE_LENGTH = 256;
export const HTTP_ENDPOINT_TIMING_MAX_OCCURRED_AT_LENGTH = 40;

export const HTTP_ENDPOINT_TIMING_METHODS = ["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"] as const;
export type HttpEndpointTimingMethod = (typeof HTTP_ENDPOINT_TIMING_METHODS)[number];

export const HTTP_ENDPOINT_TIMING_STATUS_CLASSES = ["1xx", "2xx", "3xx", "4xx", "5xx", "other"] as const;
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
  route?: { path?: string };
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
  getDbMetrics?: (
    req: EndpointTimingMiddlewareRequest & Record<string, unknown>,
  ) => { dbQueries?: number; dbDurationMs?: number; slowestQueryMs?: number } | undefined;
  onError?: (error: unknown) => void;
};

const VALID_METHODS = new Set<string>(HTTP_ENDPOINT_TIMING_METHODS);
const VALID_STATUS_CLASSES = new Set<string>(HTTP_ENDPOINT_TIMING_STATUS_CLASSES);

export function statusClassFromHttpStatus(statusCode: number): HttpEndpointTimingStatusClass {
  if (!Number.isFinite(statusCode)) {
    return "other";
  }
  const code = Math.trunc(statusCode);
  if (code >= 100 && code <= 199) return "1xx";
  if (code >= 200 && code <= 299) return "2xx";
  if (code >= 300 && code <= 399) return "3xx";
  if (code >= 400 && code <= 499) return "4xx";
  if (code >= 500 && code <= 599) return "5xx";
  return "other";
}

export function sanitizeEndpointTimingRoute(route: string): string {
  const trimmed = route.trim();
  if (!trimmed) {
    throw new Error("custd: http endpoint timing route is required");
  }
  if (trimmed.includes("://")) {
    throw new Error("custd: http endpoint timing route must be a bounded route template, not a full URL");
  }
  const queryIndex = trimmed.indexOf("?");
  const hashIndex = trimmed.indexOf("#");
  let cutIndex = -1;
  if (queryIndex >= 0 && hashIndex >= 0) {
    cutIndex = Math.min(queryIndex, hashIndex);
  } else if (queryIndex >= 0) {
    cutIndex = queryIndex;
  } else if (hashIndex >= 0) {
    cutIndex = hashIndex;
  }
  const stripped = (cutIndex >= 0 ? trimmed.slice(0, cutIndex) : trimmed).trim();
  if (!stripped) {
    throw new Error("custd: http endpoint timing route is empty after stripping query/fragment");
  }
  const chars = Array.from(stripped);
  return chars.length > HTTP_ENDPOINT_TIMING_MAX_ROUTE_LENGTH
    ? chars.slice(0, HTTP_ENDPOINT_TIMING_MAX_ROUTE_LENGTH).join("")
    : stripped;
}

function normalizeMethod(method: string): HttpEndpointTimingMethod {
  const normalized = method.trim().toUpperCase();
  if (!VALID_METHODS.has(normalized)) {
    throw new Error(`custd: unsupported http endpoint timing method ${JSON.stringify(method)}`);
  }
  return normalized as HttpEndpointTimingMethod;
}

function normalizeStatusClass(statusClass?: string, statusCode?: number): HttpEndpointTimingStatusClass {
  if (statusClass !== undefined && statusClass.trim() !== "") {
    const trimmed = statusClass.trim();
    if (!VALID_STATUS_CLASSES.has(trimmed)) {
      throw new Error(`custd: invalid http endpoint timing statusClass ${JSON.stringify(statusClass)}`);
    }
    return trimmed as HttpEndpointTimingStatusClass;
  }
  if (statusCode === undefined) {
    throw new Error("custd: http endpoint timing requires statusCode or statusClass");
  }
  return statusClassFromHttpStatus(statusCode);
}

function assertNonNegativeInteger(value: number, fieldName: string): number {
  if (!Number.isInteger(value) || value < 0) {
    throw new Error(`custd: http endpoint timing ${fieldName} must be a non-negative integer`);
  }
  return value;
}

export function createHttpEndpointTimingEvent(input: HttpEndpointTimingInput): EventEnvelope {
  const service = input.service.trim();
  if (!service) {
    throw new Error("custd: http endpoint timing service is required");
  }
  if (Array.from(service).length > HTTP_ENDPOINT_TIMING_MAX_SERVICE_LENGTH) {
    throw new Error(
      `custd: http endpoint timing service exceeds ${HTTP_ENDPOINT_TIMING_MAX_SERVICE_LENGTH} characters`,
    );
  }
  const method = normalizeMethod(input.method);
  const route = sanitizeEndpointTimingRoute(input.route);
  const statusClass = normalizeStatusClass(input.statusClass, input.statusCode);
  const durationMs = assertNonNegativeInteger(input.durationMs, "durationMs");

  const payload: HttpEndpointTimingPayload = {
    service,
    method,
    route,
    statusClass,
    durationMs,
  };
  if (input.dbQueries !== undefined) {
    payload.dbQueries = assertNonNegativeInteger(input.dbQueries, "dbQueries");
  }
  if (input.dbDurationMs !== undefined) {
    payload.dbDurationMs = assertNonNegativeInteger(input.dbDurationMs, "dbDurationMs");
  }
  if (input.slowestQueryMs !== undefined) {
    payload.slowestQueryMs = assertNonNegativeInteger(input.slowestQueryMs, "slowestQueryMs");
  }
  const occurredAt = input.occurredAt?.trim();
  if (occurredAt) {
    if (Array.from(occurredAt).length > HTTP_ENDPOINT_TIMING_MAX_OCCURRED_AT_LENGTH) {
      throw new Error(
        `custd: http endpoint timing occurredAt exceeds ${HTTP_ENDPOINT_TIMING_MAX_OCCURRED_AT_LENGTH} characters`,
      );
    }
    payload.occurredAt = occurredAt;
  }

  const companySlug = input.companySlug?.trim();
  const environment = input.environment?.trim();
  return {
    eventTypeSlug: HTTP_ENDPOINT_TIMING_EVENT_TYPE_SLUG,
    schemaVersion: HTTP_ENDPOINT_TIMING_SCHEMA_VERSION,
    timestamp: occurredAt || new Date().toISOString(),
    ...(companySlug ? { companySlug } : {}),
    ...(environment ? { environment } : {}),
    context: { device: { type: "server" } },
    payload,
  };
}

/**
 * Node/Express-compatible middleware that records bounded server-side endpoint timing.
 * Fails open: missing route templates or tracking errors never block or fail the HTTP response.
 */
export function createEndpointTimingMiddleware(options: CreateEndpointTimingMiddlewareOptions) {
  return (
    req: EndpointTimingMiddlewareRequest & Record<string, unknown>,
    res: EndpointTimingMiddlewareResponse,
    next: () => void,
  ): void => {
    const startedMs = Date.now();
    let recorded = false;
    const record = () => {
      if (recorded) return;
      recorded = true;
      const route = options.getRoute ? options.getRoute(req) : req.route?.path;
      if (!route?.trim()) {
        return;
      }
      try {
        const dbMetrics = options.getDbMetrics ? options.getDbMetrics(req) : undefined;
        const event = createHttpEndpointTimingEvent({
          companySlug: options.companySlug,
          environment: options.environment,
          service: options.service,
          method: req.method ?? "",
          route,
          statusCode: res.statusCode ?? 200,
          durationMs: Math.max(0, Math.round(Date.now() - startedMs)),
          ...(dbMetrics?.dbQueries !== undefined ? { dbQueries: dbMetrics.dbQueries } : {}),
          ...(dbMetrics?.dbDurationMs !== undefined ? { dbDurationMs: dbMetrics.dbDurationMs } : {}),
          ...(dbMetrics?.slowestQueryMs !== undefined ? { slowestQueryMs: dbMetrics.slowestQueryMs } : {}),
        });
        void Promise.resolve(options.client.track(event)).catch((error: unknown) => {
          options.onError?.(error);
        });
      } catch (error) {
        options.onError?.(error);
      }
    };

    if (typeof res.once === "function") {
      res.once("finish", record);
    } else if (typeof res.on === "function") {
      res.on("finish", record);
    }
    next();
  };
}

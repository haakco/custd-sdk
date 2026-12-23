// Telemetry query contracts: traces, logs, service dependencies, runtime health, incident context
// and saved queries. The operations live on `analytics`.
//
// The service names its search request fields in Go's spelling (`TraceID`, `MinDurationMS`), so the
// functions below map each camelCase request onto the wire names and omit what the caller left out.

/** One telemetry answer: the data, how many items it holds and which store answered. */
export type TelemetryEnvelope<T> = {
  data: T;
  count: number;
  hasMore: boolean;
  /** Pass it back as the next search's `cursor` while `hasMore`. */
  cursor?: string;
  source: string;
};

export type TelemetryTraceSummary = {
  traceId: string;
  siteUuid?: string;
  serviceName: string;
  httpRoute?: string;
  statusCode?: number;
  durationMs: number;
  spanCount: number;
  errorCount: number;
  startTime: string;
  commitSha?: string;
  releaseName?: string;
};

export type TelemetrySpan = {
  spanId: string;
  parentSpanId?: string;
  serviceName: string;
  route?: string;
  statusCode?: string;
  httpStatus?: number;
  startTime: string;
  durationMs: number;
  dbSystem?: string;
  dbSqlShape?: string;
};

/** One trace's waterfall. */
export type TelemetryTrace = { summary: TelemetryTraceSummary; spans: TelemetrySpan[]; source: string };

export type TelemetryLogEntry = {
  timestamp: string;
  serviceName: string;
  environment?: string;
  severity?: string;
  route?: string;
  traceId?: string;
  body: string;
  commitSha?: string;
};

/** One caller to callee edge. */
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

export type TelemetryRuntimeHealth = {
  serviceName: string;
  route?: string;
  openErrors: number;
  errorRate: number;
  p95Ms: number;
  lastSeenAt?: string;
  /** Tells code that reports no telemetry from healthy code, such as "instrumented" or "uninstrumented". */
  telemetryCoverage: string;
};

/** Correlated signals around one anchor. A signal the service could not read is absent. */
export type TelemetryIncidentContext = {
  anchor: string;
  trace?: TelemetryTrace;
  logs?: TelemetryLogEntry[];
  health?: TelemetryRuntimeHealth;
  dependencies?: TelemetryServiceDependency[];
  /** The contract leaves its shape open. */
  codeEvidence?: unknown;
  nextCalls?: string[];
};

/** The filter a saved query stores. Its keys belong to the caller; the service keeps them as sent. */
export type TelemetrySavedQueryFilter = { [field: string]: unknown };

export type TelemetrySavedQuery = {
  queryUuid: string;
  queryName: string;
  signalKind: string;
  filter: TelemetrySavedQueryFilter;
  createdAt: string;
  updatedAt: string;
};

/** Omit `queryUuid` to create a saved query; the server assigns it and both timestamps. */
export type TelemetrySavedQueryUpsertRequest = {
  queryUuid?: string;
  queryName: string;
  signalKind: string;
  filter: TelemetrySavedQueryFilter;
};

/** Narrows a trace search. `from` and `to` are RFC 3339 times. */
export type TelemetryTraceSearchRequest = {
  serviceName?: string;
  httpRoute?: string;
  minDurationMs?: number;
  errorsOnly?: boolean;
  from?: string;
  to?: string;
  limit?: number;
  cursor?: string;
};

/** Narrows a log search. `from` and `to` are RFC 3339 times. */
export type TelemetryLogSearchRequest = {
  serviceName?: string;
  severity?: string;
  traceId?: string;
  route?: string;
  contains?: string;
  from?: string;
  to?: string;
  limit?: number;
  cursor?: string;
};

/** Selects the logs around one RFC 3339 `anchor`, which defaults to now. */
export type TelemetryLogContextRequest = {
  serviceName?: string;
  traceId?: string;
  anchor?: string;
  /** How far to look on each side of the anchor, in whole nanoseconds. */
  windowNanoseconds?: number;
  limit?: number;
};

/** Any one of these anchors an incident. `from` and `to` are RFC 3339 times. */
export type TelemetryIncidentContextRequest = {
  traceId?: string;
  issueUuid?: string;
  siteUuid?: string;
  service?: string;
  route?: string;
  from?: string;
  to?: string;
};

/** The dependency window as RFC 3339 times. The server defaults to a recent window. */
export type TelemetryDependenciesQuery = { from?: string; to?: string };

/** The service or route to check. `windowHours` is 1 to 720 and defaults to 24. */
export type TelemetryRuntimeHealthQuery = { service?: string; route?: string; windowHours?: number };

export type TelemetryTraceFilterWire = {
  ServiceName?: string;
  HTTPRoute?: string;
  MinDurationMS?: number;
  ErrorsOnly?: boolean;
  From?: string;
  To?: string;
  Limit?: number;
  Cursor?: string;
};

export type TelemetryLogFilterWire = {
  ServiceName?: string;
  Severity?: string;
  TraceID?: string;
  Route?: string;
  Contains?: string;
  From?: string;
  To?: string;
  Limit?: number;
  Cursor?: string;
};

export type TelemetryLogContextWire = {
  ServiceName?: string;
  TraceID?: string;
  Anchor?: string;
  Window?: number;
  Limit?: number;
};

export type TelemetryIncidentWire = {
  TraceID?: string;
  IssueUUID?: string;
  SiteUUID?: string;
  Service?: string;
  Route?: string;
  From?: string;
  To?: string;
};

// JSON drops an undefined field, so an omitted filter never reaches the service, which would
// refuse an empty string as a time.
export function traceFilterWire(request: TelemetryTraceSearchRequest): TelemetryTraceFilterWire {
  return {
    ServiceName: request.serviceName,
    HTTPRoute: request.httpRoute,
    MinDurationMS: request.minDurationMs,
    ErrorsOnly: request.errorsOnly,
    From: request.from,
    To: request.to,
    Limit: request.limit,
    Cursor: request.cursor,
  };
}

export function logFilterWire(request: TelemetryLogSearchRequest): TelemetryLogFilterWire {
  return {
    ServiceName: request.serviceName,
    Severity: request.severity,
    TraceID: request.traceId,
    Route: request.route,
    Contains: request.contains,
    From: request.from,
    To: request.to,
    Limit: request.limit,
    Cursor: request.cursor,
  };
}

export function logContextWire(request: TelemetryLogContextRequest): TelemetryLogContextWire {
  return {
    ServiceName: request.serviceName,
    TraceID: request.traceId,
    Anchor: request.anchor,
    Window: request.windowNanoseconds,
    Limit: request.limit,
  };
}

export function incidentWire(request: TelemetryIncidentContextRequest): TelemetryIncidentWire {
  return {
    TraceID: request.traceId,
    IssueUUID: request.issueUuid,
    SiteUUID: request.siteUuid,
    Service: request.service,
    Route: request.route,
    From: request.from,
    To: request.to,
  };
}

export function telemetryPath(path: string, query: TelemetryDependenciesQuery | TelemetryRuntimeHealthQuery): string {
  const params = new URLSearchParams();
  for (const [name, value] of Object.entries(query)) {
    if (value !== undefined && value !== "") params.set(name, String(value));
  }
  const encoded = params.toString();
  return encoded ? `/telemetry/${path}?${encoded}` : `/telemetry/${path}`;
}

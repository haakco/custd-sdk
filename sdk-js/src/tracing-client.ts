import { secureOrLocalUrl } from "./secure-url.js";
import { callerOf, randomId, type TraceIds } from "./tracing-ids.js";
import { boundedSql, sqlWithoutValues } from "./tracing-sql.js";

export interface TracerConfig {
  /** A Custd trace key, site_tk_. It is a server secret: never put it in a browser or a mobile app. */
  key: string;
  serviceName: string;
  /** Default https://custd.com. */
  baseUrl?: string;
  environment?: string;
  /** A malformed release or commit is left out, so a bad build variable never turns tracing off. */
  release?: string;
  commit?: string;
  /** The part of all requests that is sent, 0 to 1. Default 0.01. */
  sample?: number;
  /** Requests that take this many milliseconds are always sent, and jobs that take 10 times this long. Default 500. */
  slowMs?: number;
  fetch?: typeof fetch;
  /** Unix time in milliseconds, for tests. Defaults to Date.now. */
  now?: () => number;
  /** From 0 up to but not including 1, for tests. */
  random?: () => number;
  /** As many random bytes as asked, in lower-case hexadecimal, for tests. */
  newId?: (bytes: number) => string;
}

const defaultBaseUrl = "https://custd.com";
const defaultSample = 0.01;
const defaultSlowMs = 500;
/** One of the 64 spans is the request itself. */
const maxQuerySpans = 63;
/** Bounds what one process adds to its sample when everything fails at once. */
const maxKeptPerMinute = 120;
/** Bounds the memory that finished traces take while Custd is slow. */
const maxConcurrentSends = 32;
/** fetch has no limit for connecting alone. */
const sendTimeoutMs = 2_000;
const pauseUs = 30_000_000;
const minuteUs = 60_000_000;
/** A job is expected to take longer than a request, so it is slow from this many times the limit. */
const jobSlowFactor = 10;

const spanKind = { server: 2, client: 3, consumer: 5 } as const;
type SpanKind = (typeof spanKind)[keyof typeof spanKind];
const statusError = 2;
type KeptReason = "error" | "slow";

/** Whether a path is a health check or metrics. They are asked often and say nothing about how an application runs. */
export function isHealthPath(path: string): boolean {
  return /^\/(?:up\/?|metrics\/?|(?:health|ready|live)(?:z|\/.*)?)$/u.test(path);
}

/** What a request or a job was and how it ended. */
interface Outcome {
  kind: SpanKind;
  name: string;
  hasFailed: boolean;
  errorType?: string;
  method?: string;
  route?: string;
  statusCode?: number;
}

/** Any other method is the caller's own text, so it is sent as OpenTelemetry's _OTHER. */
const methods = new Set(["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS", "CONNECT", "TRACE"]);

/** `route` is the template, such as /users/:id, and never the address. `statusCode` is 500 for an unhandled error. */
export function requestOutcome(
  requestMethod: string,
  template: string | undefined,
  statusCode: number,
  errorType?: string,
): Outcome {
  const method = methods.has(requestMethod) ? requestMethod : "_OTHER";
  const route = template || "unmatched";
  return {
    kind: spanKind.server,
    name: `${method} ${route}`,
    hasFailed: statusCode >= 500,
    errorType,
    method,
    route,
    statusCode,
  };
}

export function jobOutcome(name: string, hasFailed: boolean, errorType?: string): Outcome {
  return { kind: spanKind.consumer, name, hasFailed, errorType };
}

interface Query {
  system: string;
  sql: string;
  startUs: number;
  durationMs: number;
}

/** One running request or job. It counts every query and holds the longest ones. Times are whole microseconds. */
export class Trace {
  queryCount = 0;
  queryMs = 0;
  hasReportedError = false;
  /** In the order they ran. Their text still holds values. */
  readonly longestQueries: Query[] = [];

  constructor(
    readonly ids: TraceIds,
    readonly parentSpanId: string | undefined,
    readonly isSampled: boolean,
    readonly startUs: number,
  ) {}

  add(query: Query): void {
    this.queryCount += 1;
    this.queryMs += query.durationMs;
    if (this.longestQueries.length >= maxQuerySpans) {
      let shortest = 0;
      this.longestQueries.forEach((held, index) => {
        if (held.durationMs < this.longestQueries[shortest].durationMs) shortest = index;
      });
      if (query.durationMs <= this.longestQueries[shortest].durationMs) return;
      this.longestQueries.splice(shortest, 1);
    }
    this.longestQueries.push(query);
  }
}

/**
 * Collects one trace for each request or job, and sends a sample of them and every one that failed or was slow. Use one
 * for the whole process, because it limits how many slow and failed traces are sent each minute.
 */
export class Tracer {
  readonly url: string;
  readonly sample: number;
  readonly slowMs: number;
  private readonly resource: OtlpAttribute[];
  private readonly fetch: typeof fetch;
  private readonly now: () => number;
  private readonly random: () => number;
  private readonly newId: (bytes: number) => string;
  private minute = 0;
  private keptThisMinute = 0;
  private sending = 0;
  private failedAtUs = Number.NEGATIVE_INFINITY;

  constructor(private readonly config: TracerConfig) {
    const server = secureOrLocalUrl(config.baseUrl ?? defaultBaseUrl);
    if (server?.pathname !== "/" || !/^site_tk_[A-Za-z0-9_-]{48}$/u.test(config.key)) {
      throw new Error(invalidTracingWarning);
    }
    this.url = `${server.origin}/v1/traces`;
    this.sample = config.sample ?? defaultSample;
    this.slowMs = config.slowMs ?? defaultSlowMs;
    this.fetch = config.fetch ?? globalThis.fetch.bind(globalThis);
    this.now = config.now ?? Date.now;
    this.random = config.random ?? Math.random;
    this.newId = config.newId ?? randomId;
    this.resource = otlpAttributes({
      "service.name": config.serviceName,
      "service.version": /^[a-zA-Z0-9@._+-]{1,200}$/u.test(config.release ?? "") ? config.release : undefined,
      "deployment.environment.name": config.environment,
      "vcs.ref.head.revision": /^[0-9a-f]{7,40}$/iu.test(config.commit ?? "") ? config.commit : undefined,
      "telemetry.sdk.name": "custd",
    });
  }

  /** The caller's sampled flag is ignored: callers do not decide what is sent. */
  start(traceparent?: string | null): Trace {
    const caller = callerOf(traceparent);
    const traceId = caller?.traceId ?? this.newId(16);
    return new Trace({ traceId, spanId: this.newId(8) }, caller?.spanId, this.random() < this.sample, this.nowUs());
  }

  /** Add a query that just ended. Its values are taken out before anything is sent. */
  recordQuery(trace: Trace, system: string, sql: string, durationMs: number): void {
    const duration = Number.isFinite(durationMs) ? Math.max(0, durationMs) : 0;
    trace.add({ system, sql: boundedSql(sql), startUs: this.nowUs() - toUs(duration), durationMs: duration });
  }

  /**
   * Call this for an error that is captured while the trace goes on. The trace is then sent, also when the request ends
   * well. Gives the ids for the error, or undefined when this minute's limit leaves no room for the trace.
   */
  reportError(trace: Trace): TraceIds | undefined {
    trace.hasReportedError = true;
    return trace.isSampled || this.hasRoomToKeep() ? trace.ids : undefined;
  }

  /** Ends a trace and gives the body to send, or undefined when it is not to be sent. */
  finish(trace: Trace, outcome: Outcome): string | undefined {
    const endUs = this.nowUs();
    let kept: KeptReason | undefined;
    if (!trace.isSampled) {
      kept = this.reasonToKeep(trace, outcome, endUs);
      if (kept === undefined || !this.hasRoomToKeep()) return undefined;
      this.keptThisMinute += 1;
    }
    const spans = [
      this.rootSpan(trace, outcome, endUs, kept),
      ...trace.longestQueries.map((query) => this.querySpan(trace, query, kept)),
    ];
    return JSON.stringify({ resourceSpans: [{ resource: { attributes: this.resource }, scopeSpans: [{ spans }] }] });
  }

  /** Tries once, and not at all for 30 seconds after a failure. Never rejects. False means that the trace is lost. */
  async send(body: string): Promise<boolean> {
    try {
      const nowUs = this.nowUs();
      // A failure in the future is a clock that was set back.
      const isPaused = nowUs >= this.failedAtUs && nowUs - this.failedAtUs < pauseUs;
      if (isPaused || this.sending >= maxConcurrentSends) return false;
      this.sending += 1;
      const isAccepted = await this.post(body).finally(() => {
        this.sending -= 1;
      });
      if (!isAccepted) this.failedAtUs = this.nowUs();
      return isAccepted;
    } catch {
      return false;
    }
  }

  private async post(body: string): Promise<boolean> {
    try {
      const response = await this.fetch(this.url, {
        method: "POST",
        body,
        headers: { Authorization: `Bearer ${this.config.key}`, "Content-Type": "application/json" },
        // Workers refuse "error". With "manual" a redirect is an answer that is not a success, and is not followed.
        redirect: "manual",
        signal: AbortSignal.timeout(sendTimeoutMs),
      });
      // An answer that is not read keeps its connection.
      void response.body?.cancel().catch(() => undefined);
      return response.ok;
    } catch {
      return false;
    }
  }

  private reasonToKeep(trace: Trace, outcome: Outcome, endUs: number): KeptReason | undefined {
    if (outcome.hasFailed || trace.hasReportedError) return "error";
    const slowMs = this.slowMs * (outcome.kind === spanKind.consumer ? jobSlowFactor : 1);
    return endUs - trace.startUs >= toUs(slowMs) ? "slow" : undefined;
  }

  private hasRoomToKeep(): boolean {
    const minute = Math.floor(this.nowUs() / minuteUs);
    if (minute !== this.minute) {
      this.minute = minute;
      this.keptThisMinute = 0;
    }
    return this.keptThisMinute < maxKeptPerMinute;
  }

  private nowUs(): number {
    return toUs(this.now());
  }

  private rootSpan(trace: Trace, outcome: Outcome, endUs: number, kept: KeptReason | undefined) {
    return {
      ...trace.ids,
      parentSpanId: trace.parentSpanId,
      name: outcome.name,
      kind: outcome.kind,
      startTimeUnixNano: toNanos(trace.startUs),
      // The system clock can be set back while a request runs, and Custd refuses a span that ends before it starts.
      endTimeUnixNano: toNanos(Math.max(trace.startUs, endUs)),
      attributes: otlpAttributes({
        "http.route": outcome.route,
        "http.request.method": outcome.method,
        "http.response.status_code": outcome.statusCode,
        "error.type": outcome.hasFailed ? outcome.errorType : undefined,
        "db.query.count": trace.queryCount,
        "db.duration_ms": { doubleValue: Math.round(trace.queryMs * 10) / 10 },
        "custd.trace.kept": kept,
      }),
      ...(outcome.hasFailed ? { status: { code: statusError } } : {}),
    };
  }

  private querySpan(trace: Trace, query: Query, kept: KeptReason | undefined) {
    return {
      traceId: trace.ids.traceId,
      spanId: this.newId(8),
      parentSpanId: trace.ids.spanId,
      name: query.system,
      kind: spanKind.client,
      startTimeUnixNano: toNanos(query.startUs),
      endTimeUnixNano: toNanos(query.startUs + toUs(query.durationMs)),
      attributes: otlpAttributes({
        "db.system.name": query.system,
        "db.query.text": sqlWithoutValues(query.system, query.sql),
        "custd.trace.kept": kept,
      }),
    };
  }
}

interface OtlpAttribute {
  key: string;
  value: { stringValue: string } | { intValue: string } | { doubleValue: number };
}

/** Undefined and empty values are left out. A number is a whole one. */
function otlpAttributes(values: Record<string, string | number | { doubleValue: number } | undefined>) {
  return Object.entries(values).flatMap(([key, value]): OtlpAttribute[] => {
    if (value === undefined || value === "") return [];
    if (typeof value === "string") return [{ key, value: { stringValue: value } }];
    return [{ key, value: typeof value === "number" ? { intValue: String(value) } : value }];
  });
}

/** Whole microseconds, because a number cannot hold today's time in nanoseconds. */
const toUs = (ms: number): number => Math.round(ms * 1_000);
const toNanos = (us: number): string => `${us}000`;

export type TracerEnvConfig = Omit<TracerConfig, "key"> & { key?: string };

const settingNames = ["CUSTD_TRACE_KEY", "CUSTD_TRACE_SAMPLE", "CUSTD_TRACE_SLOW_MS", "CUSTD_API_URL"] as const;
export type TraceSettings = Partial<Record<(typeof settingNames)[number], string>>;

/** Only the settings of tracing, because a copy of a whole Node environment is slow. */
export function traceSettingsOf(env: Record<string, unknown>): TraceSettings {
  const settings: TraceSettings = {};
  for (const name of settingNames) {
    const value = env[name];
    if (typeof value === "string" && value.trim()) settings[name] = value.trim();
  }
  return settings;
}

/** What to say when tracing was asked for and cannot run. It never shows a part of the key. */
export const invalidTracingWarning = "custd: tracing is off, because the trace key or the server URL is not valid";

/**
 * Takes from the settings what the configuration leaves out. Undefined without a key: tracing is off. Throws when the
 * key or the server URL is not valid.
 */
export function tracerFromEnv(config: TracerEnvConfig, settings: TraceSettings): Tracer | undefined {
  const key = config.key ?? settings.CUSTD_TRACE_KEY;
  if (!key) return undefined;
  return new Tracer({
    ...config,
    key,
    baseUrl: config.baseUrl ?? settings.CUSTD_API_URL,
    sample: config.sample ?? sampleFrom(settings.CUSTD_TRACE_SAMPLE ?? ""),
    slowMs: config.slowMs ?? slowMsFrom(settings.CUSTD_TRACE_SLOW_MS ?? ""),
  });
}

/** The default when the text is not a number from 0 to 1. */
function sampleFrom(text: string): number {
  const isNumber = /^\+?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/iu.test(text);
  return isNumber && Number(text) <= 1 ? Number(text) : defaultSample;
}

/** The default when the text is not a whole number above 0. */
function slowMsFrom(text: string): number {
  return /^[1-9][0-9]{0,8}$/u.test(text) ? Number(text) : defaultSlowMs;
}

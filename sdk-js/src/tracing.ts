import { AsyncLocalStorage } from "node:async_hooks";
import {
  invalidTracingWarning,
  isHealthPath,
  jobOutcome,
  requestOutcome,
  type Trace,
  type Tracer,
  type TracerEnvConfig,
  type TraceSettings,
  tracerFromEnv,
  traceSettingsOf,
} from "./tracing-client.js";
import { type ExpressRequest, expressRoute, withoutQuestionMarks } from "./tracing-express.js";
import type { TraceIds } from "./tracing-ids.js";

// Slow page and query tracing for servers. It is its own package entry, and no browser or mobile entry may import it:
// the key is a server secret.

export type { TraceIds };

export interface TracingOptions extends TracerEnvConfig {
  /** Optional isolated env source for tests; defaults to globalThis.process?.env. */
  env?: Record<string, string | undefined>;
}

/** What a Cloudflare Worker gets next to its event. */
export interface WorkerScope {
  /** The Worker's bindings. The CUSTD_TRACE_ settings are read from here first. */
  env?: unknown;
  ctx?: unknown;
}

/** The parts of a request that tracing reads; Request has them. */
export interface FetchRequest {
  url: string;
  method: string;
  headers: { get(name: string): string | null };
}

/** The parts of Node's IncomingMessage, and of what Express and Connect add to it, that tracing reads. */
export interface NodeRequest extends ExpressRequest {
  url?: string;
  originalUrl?: string;
  method?: string;
  headers: Record<string, string | string[] | undefined>;
}

/** The parts of Node's ServerResponse that tracing reads. */
export interface NodeResponse {
  statusCode: number;
  once(event: "close", listener: () => void): unknown;
}

/** One running request or job. Its trace is gone when it has ended, because timers can hold on to this for long. */
interface Running {
  tracer: Tracer;
  trace?: Trace;
  route?: string;
  errorType?: string;
}

const storage = new AsyncLocalStorage<Running>();

/** An error that nothing handled is often reported after its request or job has ended. */
const endedErrors = new WeakMap<object, TraceIds>();

/** A lost trace is acceptable. A request that fails because of tracing is not. */
function quietly<T>(step: () => T): T | undefined {
  try {
    return step();
  } catch {
    return undefined;
  }
}

const isObject = (value: unknown): value is object => typeof value === "object" && value !== null;

/** The name that error capture sends too. Never the message. */
const errorTypeOf = (error: unknown): string =>
  error instanceof Error && /^[A-Za-z_$][A-Za-z0-9_$.]{0,127}$/u.test(error.name) ? error.name : "Error";

/** What a BullMQ job throws when it moved itself back to wait, for a delay, a limit or its children. */
function isQueueSignal(error: unknown): boolean {
  return error instanceof Error && error.message.startsWith("bullmq:");
}

/** The running request or job, or undefined after it has ended. */
function current(): Running | undefined {
  const running = storage.getStore();
  return running?.trace ? running : undefined;
}

/**
 * Traces the requests and jobs of a server. Make one for the whole process. Without CUSTD_TRACE_KEY it only runs your
 * code, and with a key or a server URL that is not valid it also says so once with console.warn. Workers do not promise
 * shared memory between requests, so there the pause after a failed send and the limit for each minute hold only within
 * one isolate.
 */
export class Tracing {
  private tracer?: Tracer;
  private isInvalid = false;
  /** What the process environment says, read once at the first request or job. */
  private settings?: TraceSettings;

  constructor(private readonly options: TracingOptions) {
    // For the warning at the start. An application may still load its environment after this.
    this.open(this.processSettings());
  }

  /**
   * Middleware for Express, Connect and Node's own server. Add it first. Give it no arguments: `app.use(tracing.middleware)`.
   * The route is what nameRoute says, or else Express's own template. A route in a mounted router is unmatched when
   * Express does not keep the template of the mount, as before version 2.3 of its router package.
   */
  readonly middleware = (request: NodeRequest, response: NodeResponse, next: () => void): void => {
    const running = quietly(() => {
      const path = (request.originalUrl ?? request.url ?? "").split("?", 1)[0];
      const { traceparent } = request.headers;
      const started = this.start(path, typeof traceparent === "string" ? traceparent : undefined);
      if (!started) return undefined;
      response.once("close", () => {
        const { method = "" } = request;
        this.finish(started, () =>
          requestOutcome(
            method,
            started.route ?? quietly(() => expressRoute(request)),
            response.statusCode,
            started.errorType,
          ),
        );
      });
      return started;
    });
    if (running) storage.run(running, next);
    else next();
  };

  /**
   * Wraps a fetch handler, such as a Worker's or a Hono app's. A trace is sent through `ctx.waitUntil` where there is
   * one, and otherwise in the background. Name the route with nameRoute.
   */
  wrapFetch<Request extends FetchRequest, Rest extends unknown[], Response extends { status: number }>(
    handler: (request: Request, ...rest: Rest) => Response | Promise<Response>,
  ): (request: Request, ...rest: Rest) => Promise<Response> {
    return async (request, ...rest) => {
      const [env, ctx] = rest;
      const running = quietly(() => this.start(new URL(request.url).pathname, request.headers.get("traceparent"), env));
      if (!running) return handler(request, ...rest);
      const { method } = request;
      try {
        const response = await storage.run(running, () => handler(request, ...rest));
        this.finish(running, () => requestOutcome(method, running.route, response.status, running.errorType), ctx);
        return response;
      } catch (error) {
        this.finish(running, () => requestOutcome(method, running.route, 500, errorTypeOf(error)), ctx, error);
        throw error;
      }
    };
  }

  /**
   * Runs a queued or scheduled job as a trace of its own, or as a part of the request or job that it runs in.
   *
   * @param name The job's class or function, and never text that can hold a value.
   * @param scope In a Worker, the `env` and `ctx` of the event.
   */
  async runJob<T>(name: string, work: () => T | Promise<T>, scope: WorkerScope = {}): Promise<T> {
    const running = quietly(() => this.start("", undefined, scope.env));
    if (!running) return work();
    try {
      const result = await storage.run(running, work);
      this.finish(running, () => jobOutcome(name, false), scope.ctx);
      return result;
    } catch (error) {
      this.finish(running, () => jobOutcome(name, !isQueueSignal(error), errorTypeOf(error)), scope.ctx, error);
      throw error;
    }
  }

  /** Undefined when there is nothing to trace: tracing is off, a health check, or a part of what already runs. */
  private start(path: string, traceparent?: string | null, workerEnv?: unknown): Running | undefined {
    if (current() || isHealthPath(path)) return undefined;
    if (!this.tracer) {
      this.settings ??= this.processSettings();
      this.open(
        isObject(workerEnv)
          ? { ...this.settings, ...traceSettingsOf(workerEnv as Record<string, unknown>) }
          : this.settings,
      );
    }
    return this.tracer && { tracer: this.tracer, trace: this.tracer.start(traceparent) };
  }

  private processSettings(): TraceSettings {
    const env = this.options.env ?? (globalThis as { process?: { env?: Record<string, unknown> } }).process?.env ?? {};
    return traceSettingsOf(env);
  }

  private open(settings: TraceSettings): void {
    if (this.isInvalid) return;
    try {
      this.tracer = tracerFromEnv(this.options, settings);
    } catch {
      this.isInvalid = true;
      console.warn(invalidTracingWarning);
    }
  }

  private finish(
    running: Running,
    outcome: () => ReturnType<typeof requestOutcome>,
    ctx?: unknown,
    thrown?: unknown,
  ): void {
    quietly(() => {
      const { tracer, trace } = running;
      running.trace = undefined;
      const body = trace && tracer.finish(trace, outcome());
      if (!trace || body === undefined) return;
      if (isObject(thrown)) endedErrors.set(thrown, trace.ids);
      const sent = tracer.send(body);
      const scope = ctx as { waitUntil?: (work: Promise<unknown>) => void } | undefined;
      if (typeof scope?.waitUntil === "function") scope.waitUntil(sent);
    });
  }
}

/** Turns tracing on when CUSTD_TRACE_KEY is set. */
export function createTracing(options: TracingOptions): Tracing {
  return new Tracing(options);
}

/** Names the running request by its route template, such as /orders/:id. Never pass the address. The last call counts. */
export function nameRoute(template: string): void {
  quietly(() => {
    const running = current();
    if (running) running.route = withoutQuestionMarks(template);
  });
}

/**
 * Adds a query that just ended to the running request or job.
 *
 * @param system OpenTelemetry's db.system.name: postgresql, mysql, mariadb, sqlite (also for D1) or
 * microsoft.sql_server. The text of a query in any other system is not sent.
 * @param sql The query as the database got it. Its values are taken out before anything is sent.
 */
export function recordQuery(system: string, sql: string, durationMs: number): void {
  quietly(() => {
    const running = current();
    if (running?.trace) running.tracer.recordQuery(running.trace, system, sql, durationMs);
  });
}

/** Runs a query, and adds it to the running request or job with the time it took, also when it fails. */
export async function traceQuery<T>(system: string, sql: string, run: () => T | PromiseLike<T>): Promise<T> {
  const startedAt = performance.now();
  try {
    return await run();
  } finally {
    recordQuery(system, sql, performance.now() - startedAt);
  }
}

/**
 * Call this for an error that you capture. It keeps the trace that the error happened in and gives the ids for
 * captureException. Undefined when there is no trace, or no room for it this minute.
 */
export function reportError(error: unknown): TraceIds | undefined {
  return quietly(() => {
    const ended = isObject(error) ? endedErrors.get(error) : undefined;
    const running = current();
    if (ended || !running?.trace) return ended;
    running.errorType = errorTypeOf(error);
    return running.tracer.reportError(running.trace);
  });
}

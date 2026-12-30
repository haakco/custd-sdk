import { type TracerEnvConfig } from "./tracing-client.js";
import { type ExpressRequest } from "./tracing-express.js";
import type { TraceIds } from "./tracing-ids.js";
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
    headers: {
        get(name: string): string | null;
    };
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
/**
 * Traces the requests and jobs of a server. Make one for the whole process. Without CUSTD_TRACE_KEY it only runs your
 * code, and with a key or a server URL that is not valid it also says so once with console.warn. Workers do not promise
 * shared memory between requests, so there the pause after a failed send and the limit for each minute hold only within
 * one isolate.
 */
export declare class Tracing {
    private readonly options;
    private tracer?;
    private isInvalid;
    /** What the process environment says, read once at the first request or job. */
    private settings?;
    constructor(options: TracingOptions);
    /**
     * Middleware for Express, Connect and Node's own server. Add it first. Give it no arguments: `app.use(tracing.middleware)`.
     * The route is what nameRoute says, or else Express's own template. A route in a mounted router is unmatched when
     * Express does not keep the template of the mount, as before version 2.3 of its router package.
     */
    readonly middleware: (request: NodeRequest, response: NodeResponse, next: () => void) => void;
    /**
     * Wraps a fetch handler, such as a Worker's or a Hono app's. A trace is sent through `ctx.waitUntil` where there is
     * one, and otherwise in the background. Name the route with nameRoute.
     */
    wrapFetch<Request extends FetchRequest, Rest extends unknown[], Response extends {
        status: number;
    }>(handler: (request: Request, ...rest: Rest) => Response | Promise<Response>): (request: Request, ...rest: Rest) => Promise<Response>;
    /**
     * Runs a queued or scheduled job as a trace of its own, or as a part of the request or job that it runs in.
     *
     * @param name The job's class or function, and never text that can hold a value.
     * @param scope In a Worker, the `env` and `ctx` of the event.
     */
    runJob<T>(name: string, work: () => T | Promise<T>, scope?: WorkerScope): Promise<T>;
    /** Undefined when there is nothing to trace: tracing is off, a health check, or a part of what already runs. */
    private start;
    private processSettings;
    private open;
    private finish;
}
/** Turns tracing on when CUSTD_TRACE_KEY is set. */
export declare function createTracing(options: TracingOptions): Tracing;
/** Names the running request by its route template, such as /orders/:id. Never pass the address. The last call counts. */
export declare function nameRoute(template: string): void;
/**
 * Adds a query that just ended to the running request or job.
 *
 * @param system OpenTelemetry's db.system.name: postgresql, mysql, mariadb, sqlite (also for D1) or
 * microsoft.sql_server. The text of a query in any other system is not sent.
 * @param sql The query as the database got it. Its values are taken out before anything is sent.
 */
export declare function recordQuery(system: string, sql: string, durationMs: number): void;
/** Runs a query, and adds it to the running request or job with the time it took, also when it fails. */
export declare function traceQuery<T>(system: string, sql: string, run: () => T | PromiseLike<T>): Promise<T>;
/**
 * Call this for an error that you capture. It keeps the trace that the error happened in and gives the ids for
 * captureException. Undefined when there is no trace, or no room for it this minute.
 */
export declare function reportError(error: unknown): TraceIds | undefined;

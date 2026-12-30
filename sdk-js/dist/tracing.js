import { AsyncLocalStorage } from "node:async_hooks";
import { invalidTracingWarning, isHealthPath, jobOutcome, requestOutcome, tracerFromEnv, traceSettingsOf, } from "./tracing-client.js";
import { expressRoute, withoutQuestionMarks } from "./tracing-express.js";
const storage = new AsyncLocalStorage();
/** An error that nothing handled is often reported after its request or job has ended. */
const endedErrors = new WeakMap();
/** A lost trace is acceptable. A request that fails because of tracing is not. */
function quietly(step) {
    try {
        return step();
    }
    catch {
        return undefined;
    }
}
const isObject = (value) => typeof value === "object" && value !== null;
/** The name that error capture sends too. Never the message. */
const errorTypeOf = (error) => error instanceof Error && /^[A-Za-z_$][A-Za-z0-9_$.]{0,127}$/u.test(error.name) ? error.name : "Error";
/** What a BullMQ job throws when it moved itself back to wait, for a delay, a limit or its children. */
function isQueueSignal(error) {
    return error instanceof Error && error.message.startsWith("bullmq:");
}
/** The running request or job, or undefined after it has ended. */
function current() {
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
    constructor(options) {
        this.options = options;
        this.isInvalid = false;
        /**
         * Middleware for Express, Connect and Node's own server. Add it first. Give it no arguments: `app.use(tracing.middleware)`.
         * The route is what nameRoute says, or else Express's own template. A route in a mounted router is unmatched when
         * Express does not keep the template of the mount, as before version 2.3 of its router package.
         */
        this.middleware = (request, response, next) => {
            const running = quietly(() => {
                const path = (request.originalUrl ?? request.url ?? "").split("?", 1)[0];
                const { traceparent } = request.headers;
                const started = this.start(path, typeof traceparent === "string" ? traceparent : undefined);
                if (!started)
                    return undefined;
                response.once("close", () => {
                    const { method = "" } = request;
                    this.finish(started, () => requestOutcome(method, started.route ?? quietly(() => expressRoute(request)), response.statusCode, started.errorType));
                });
                return started;
            });
            if (running)
                storage.run(running, next);
            else
                next();
        };
        // For the warning at the start. An application may still load its environment after this.
        this.open(this.processSettings());
    }
    /**
     * Wraps a fetch handler, such as a Worker's or a Hono app's. A trace is sent through `ctx.waitUntil` where there is
     * one, and otherwise in the background. Name the route with nameRoute.
     */
    wrapFetch(handler) {
        return async (request, ...rest) => {
            const [env, ctx] = rest;
            const running = quietly(() => this.start(new URL(request.url).pathname, request.headers.get("traceparent"), env));
            if (!running)
                return handler(request, ...rest);
            const { method } = request;
            try {
                const response = await storage.run(running, () => handler(request, ...rest));
                this.finish(running, () => requestOutcome(method, running.route, response.status, running.errorType), ctx);
                return response;
            }
            catch (error) {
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
    async runJob(name, work, scope = {}) {
        const running = quietly(() => this.start("", undefined, scope.env));
        if (!running)
            return work();
        try {
            const result = await storage.run(running, work);
            this.finish(running, () => jobOutcome(name, false), scope.ctx);
            return result;
        }
        catch (error) {
            this.finish(running, () => jobOutcome(name, !isQueueSignal(error), errorTypeOf(error)), scope.ctx, error);
            throw error;
        }
    }
    /** Undefined when there is nothing to trace: tracing is off, a health check, or a part of what already runs. */
    start(path, traceparent, workerEnv) {
        if (current() || isHealthPath(path))
            return undefined;
        if (!this.tracer) {
            this.settings ?? (this.settings = this.processSettings());
            this.open(isObject(workerEnv)
                ? { ...this.settings, ...traceSettingsOf(workerEnv) }
                : this.settings);
        }
        return this.tracer && { tracer: this.tracer, trace: this.tracer.start(traceparent) };
    }
    processSettings() {
        const env = this.options.env ?? globalThis.process?.env ?? {};
        return traceSettingsOf(env);
    }
    open(settings) {
        if (this.isInvalid)
            return;
        try {
            this.tracer = tracerFromEnv(this.options, settings);
        }
        catch {
            this.isInvalid = true;
            console.warn(invalidTracingWarning);
        }
    }
    finish(running, outcome, ctx, thrown) {
        quietly(() => {
            const { tracer, trace } = running;
            running.trace = undefined;
            const body = trace && tracer.finish(trace, outcome());
            if (!trace || body === undefined)
                return;
            if (isObject(thrown))
                endedErrors.set(thrown, trace.ids);
            const sent = tracer.send(body);
            const scope = ctx;
            if (typeof scope?.waitUntil === "function")
                scope.waitUntil(sent);
        });
    }
}
/** Turns tracing on when CUSTD_TRACE_KEY is set. */
export function createTracing(options) {
    return new Tracing(options);
}
/** Names the running request by its route template, such as /orders/:id. Never pass the address. The last call counts. */
export function nameRoute(template) {
    quietly(() => {
        const running = current();
        if (running)
            running.route = withoutQuestionMarks(template);
    });
}
/**
 * Adds a query that just ended to the running request or job.
 *
 * @param system OpenTelemetry's db.system.name: postgresql, mysql, mariadb, sqlite (also for D1) or
 * microsoft.sql_server. The text of a query in any other system is not sent.
 * @param sql The query as the database got it. Its values are taken out before anything is sent.
 */
export function recordQuery(system, sql, durationMs) {
    quietly(() => {
        const running = current();
        if (running?.trace)
            running.tracer.recordQuery(running.trace, system, sql, durationMs);
    });
}
/** Runs a query, and adds it to the running request or job with the time it took, also when it fails. */
export async function traceQuery(system, sql, run) {
    const startedAt = performance.now();
    try {
        return await run();
    }
    finally {
        recordQuery(system, sql, performance.now() - startedAt);
    }
}
/**
 * Call this for an error that you capture. It keeps the trace that the error happened in and gives the ids for
 * captureException. Undefined when there is no trace, or no room for it this minute.
 */
export function reportError(error) {
    return quietly(() => {
        const ended = isObject(error) ? endedErrors.get(error) : undefined;
        const running = current();
        if (ended || !running?.trace)
            return ended;
        running.errorType = errorTypeOf(error);
        return running.tracer.reportError(running.trace);
    });
}

import { type TraceIds } from "./tracing-ids.js";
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
declare const spanKind: {
    readonly server: 2;
    readonly client: 3;
    readonly consumer: 5;
};
type SpanKind = (typeof spanKind)[keyof typeof spanKind];
/** Whether a path is a health check or metrics. They are asked often and say nothing about how an application runs. */
export declare function isHealthPath(path: string): boolean;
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
/** `route` is the template, such as /users/:id, and never the address. `statusCode` is 500 for an unhandled error. */
export declare function requestOutcome(requestMethod: string, template: string | undefined, statusCode: number, errorType?: string): Outcome;
export declare function jobOutcome(name: string, hasFailed: boolean, errorType?: string): Outcome;
interface Query {
    system: string;
    sql: string;
    startUs: number;
    durationMs: number;
}
/** One running request or job. It counts every query and holds the longest ones. Times are whole microseconds. */
export declare class Trace {
    readonly ids: TraceIds;
    readonly parentSpanId: string | undefined;
    readonly isSampled: boolean;
    readonly startUs: number;
    queryCount: number;
    queryMs: number;
    hasReportedError: boolean;
    /** In the order they ran. Their text still holds values. */
    readonly longestQueries: Query[];
    constructor(ids: TraceIds, parentSpanId: string | undefined, isSampled: boolean, startUs: number);
    add(query: Query): void;
}
/**
 * Collects one trace for each request or job, and sends a sample of them and every one that failed or was slow. Use one
 * for the whole process, because it limits how many slow and failed traces are sent each minute.
 */
export declare class Tracer {
    private readonly config;
    readonly url: string;
    readonly sample: number;
    readonly slowMs: number;
    private readonly resource;
    private readonly fetch;
    private readonly now;
    private readonly random;
    private readonly newId;
    private minute;
    private keptThisMinute;
    private sending;
    private failedAtUs;
    constructor(config: TracerConfig);
    /** The caller's sampled flag is ignored: callers do not decide what is sent. */
    start(traceparent?: string | null): Trace;
    /** Add a query that just ended. Its values are taken out before anything is sent. */
    recordQuery(trace: Trace, system: string, sql: string, durationMs: number): void;
    /**
     * Call this for an error that is captured while the trace goes on. The trace is then sent, also when the request ends
     * well. Gives the ids for the error, or undefined when this minute's limit leaves no room for the trace.
     */
    reportError(trace: Trace): TraceIds | undefined;
    /** Ends a trace and gives the body to send, or undefined when it is not to be sent. */
    finish(trace: Trace, outcome: Outcome): string | undefined;
    /** Tries once, and not at all for 30 seconds after a failure. Never rejects. False means that the trace is lost. */
    send(body: string): Promise<boolean>;
    private post;
    private reasonToKeep;
    private hasRoomToKeep;
    private nowUs;
    private rootSpan;
    private querySpan;
}
export type TracerEnvConfig = Omit<TracerConfig, "key"> & {
    key?: string;
};
declare const settingNames: readonly ["CUSTD_TRACE_KEY", "CUSTD_TRACE_SAMPLE", "CUSTD_TRACE_SLOW_MS", "CUSTD_API_URL"];
export type TraceSettings = Partial<Record<(typeof settingNames)[number], string>>;
/** Only the settings of tracing, because a copy of a whole Node environment is slow. */
export declare function traceSettingsOf(env: Record<string, unknown>): TraceSettings;
/** What to say when tracing was asked for and cannot run. It never shows a part of the key. */
export declare const invalidTracingWarning = "custd: tracing is off, because the trace key or the server URL is not valid";
/**
 * Takes from the settings what the configuration leaves out. Undefined without a key: tracing is off. Throws when the
 * key or the server URL is not valid.
 */
export declare function tracerFromEnv(config: TracerEnvConfig, settings: TraceSettings): Tracer | undefined;
export {};

import { type ErrorResendOptions } from "./error-resend.js";
/** A registered browser Site and a server-only Site must use different write keys. */
export interface ErrorCaptureConfig {
    baseUrl: string;
    writeKey: string;
    environment: string;
    release?: string;
    /**
     * The 7 to 40 hex character commit this application was built from. It is sent with captureException, never with
     * relayed events. A malformed value is ignored.
     */
    commit?: string;
    /**
     * The local folder that code file names are made relative to. Files outside it, and browser URLs, keep their base
     * name.
     */
    repoRoot?: string;
    /**
     * Where repoRoot lies in the repository, such as "services/api", when it is not the repository's own root. A
     * malformed value is ignored.
     */
    repoPath?: string;
    /** Opt-in scrubbed exception messages (default false). */
    includeErrorMessage?: boolean;
    fetch?: typeof fetch;
    /** Injectable millisecond clock for token-bucket refill tests. Defaults to Date.now. */
    now?: () => number;
    /** Refill rate for the 20-capture burst bucket (default 20/min). */
    refillPerMinute?: number;
}
export interface ErrorCaptureEnvOptions extends Omit<ErrorCaptureConfig, "baseUrl" | "writeKey" | "environment"> {
    baseUrl?: string;
    writeKey?: string;
    environment?: string;
    /** Optional isolated env source for tests; defaults to globalThis.process?.env. */
    env?: Record<string, string | undefined>;
}
/** Reads server error capture defaults from CUSTD_ERROR_WRITE_KEY and CUSTD_API_URL. */
export declare function createErrorCaptureConfigFromEnv(overrides?: ErrorCaptureEnvOptions): ErrorCaptureConfig;
/** Constructs an ErrorCaptureClient from server environment defaults with optional overrides. */
export declare function createErrorCaptureClientFromEnv(overrides?: ErrorCaptureEnvOptions): ErrorCaptureClient;
export interface CaptureMessageRequest {
    message: string;
    level?: "debug" | "info" | "warning" | "error" | "fatal";
    correlationId?: string;
    /** Lowercase SHA-256 hex digest from hashUserKey(). Never pass raw IDs or emails. */
    userKeyHash?: string;
    traceId?: string;
    spanId?: string;
    commit?: string;
    tags?: Record<string, string>;
    contexts?: Record<string, Record<string, unknown>>;
    breadcrumbs?: Array<Record<string, unknown>>;
    extra?: Record<string, unknown>;
}
export declare const BROWSER_CAPTURE_MECHANISMS: {
    readonly windowError: "auto.browser.global_handlers.onerror";
    readonly unhandledRejection: "auto.browser.global_handlers.onunhandledrejection";
};
export type BrowserCaptureMechanism = (typeof BROWSER_CAPTURE_MECHANISMS)[keyof typeof BROWSER_CAPTURE_MECHANISMS];
export interface CaptureExceptionRequest {
    error: unknown;
    mode?: "handled" | "unhandled";
    /** Known browser capture path; unrecognized values are ignored. */
    mechanismType?: BrowserCaptureMechanism;
    /** Application-owned ULID; no user, account or request content. */
    correlationId?: string;
    /** Lowercase SHA-256 hex digest from hashUserKey(). Never pass raw IDs or emails. */
    userKeyHash?: string;
    /** W3C trace the error happened in, 32 lowercase hex characters, so Custd can show the request that failed. */
    traceId?: string;
    /** W3C span within that trace, 16 lowercase hex characters. */
    spanId?: string;
}
export interface ErrorCaptureResult {
    outcome: "accepted" | "unavailable" | "rejected" | "limited";
    status?: number;
    /** This try failed, and the client sends the report again by itself. */
    willResend?: true;
}
export interface ErrorFrame {
    filename: string;
    function?: string;
    lineno: number;
    colno?: number;
    /** True for the application's own code, false for a dependency. Left out when the SDK cannot tell. */
    in_app?: boolean;
}
/** Sanitized app-to-server relay contract. Credentials and raw error content never enter it; a scrubbed message is opt-in. */
export interface ErrorCaptureEvent {
    eventId?: string;
    platform: "javascript" | "go";
    exceptionType: string;
    frames: ErrorFrame[];
    mode: "handled" | "unhandled";
    environment: string;
    release?: string;
    correlationId?: string;
    userKeyHash?: string;
    /** W3C trace the error happened in, 32 lowercase hex characters, so Custd can show the request that failed. */
    traceId?: string;
    /** W3C span within that trace, 16 lowercase hex characters. */
    spanId?: string;
    /** Scrubbed error message of at most 1024 characters. A relay scrubs it again and may drop it. */
    message?: string;
}
export interface ErrorCaptureEventConfig {
    environment: string;
    release?: string;
    eventId?: string;
    /** Opt-in scrubbed error message (default false). */
    includeErrorMessage?: boolean;
}
/** Pure formatter for authenticated application relays, including Expo without browser globals. */
export declare function createErrorCaptureEvent(request: CaptureExceptionRequest, config: ErrorCaptureEventConfig): ErrorCaptureEvent;
/** Pure lowercase SHA-256 hex digest of a trimmed non-empty user key (no node:crypto import). */
export declare function hashUserKey(key: string): string;
/**
 * Native Custd collector with a refilling 20-event burst bucket. A report that got no answer, 429 or 5xx is sent again
 * in the background, at most three times. Nothing is stored on the device.
 */
export declare class ErrorCaptureClient {
    private readonly config;
    private readonly origin;
    private readonly send;
    private readonly now;
    private readonly refillPerMs;
    private tokens;
    private lastRefillMs;
    private concurrent;
    constructor(config: ErrorCaptureConfig);
    private tryAcquire;
    /** Always resolves: optional diagnostics never changes the operation that failed. */
    captureException(request: CaptureExceptionRequest, resend?: ErrorResendOptions): Promise<ErrorCaptureResult>;
    /** Sends an exception-less message event matching Custd's rich error-occurred schema when includeErrorMessage is enabled. */
    captureMessage(request: CaptureMessageRequest, resend?: ErrorResendOptions): Promise<ErrorCaptureResult>;
    /**
     * Relay one event an application formatted with createErrorCaptureEvent. The environment and
     * Site key are this client's own; its release replaces the event's when set. An unknown field
     * or an unsafe value is rejected without a request. Its message is scrubbed again, and dropped
     * unless this client has includeErrorMessage.
     */
    captureEvent(event: ErrorCaptureEvent, resend?: ErrorResendOptions): Promise<ErrorCaptureResult>;
    private deliver;
    private sendEnvelope;
    private post;
}
export declare function createOpaqueEventId(): string;
/**
 * The function of one stack line, as V8, Hermes, Firefox and Safari write it: `Case.close`. It leaves out the marks of
 * a constructor, an async call and an alias. Undefined for an anonymous function.
 */
export declare function stackLineFunction(line: string): string | undefined;
/** Install once at the application boundary; close it when that application unmounts. */
export declare function installBrowserErrorCapture(client: Pick<ErrorCaptureClient, "captureException">): () => void;
export type NativeErrorHandler = (error: unknown, fatal?: boolean) => void;
/** React Native ErrorUtils-shaped seam; no native dependencies or global patching. */
export interface NativeErrorSource {
    getGlobalHandler(): NativeErrorHandler;
    setGlobalHandler(handler: NativeErrorHandler): void;
}
/** Capture delivery remains bounded by the caller; native error handling always runs. */
export declare function installNativeErrorCapture(source: NativeErrorSource, capture: (request: CaptureExceptionRequest) => unknown): () => void;
/** React Native / Hermes promise-rejection tracking seam (e.g. `promise/setimmediate/rejection-tracking`). */
export interface NativeRejectionTracker {
    enable(options: {
        allRejections: boolean;
        onUnhandled: (id: number, error: unknown) => void;
        onHandled?: (id: number) => void;
    }): void;
    disable(): void;
}
/** Capture unhandled promise rejections in React Native / Hermes without crashing or patching globals. */
export declare function installNativeUnhandledRejectionCapture(tracker: NativeRejectionTracker, capture: (request: CaptureExceptionRequest) => unknown): () => void;

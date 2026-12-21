import { SDK_VERSION } from "./version.js";
/** Pure formatter for authenticated application relays, including Expo without browser globals. */
export function createErrorCaptureEvent(request, config) {
    if (!/^[a-zA-Z0-9._-]{1,64}$/u.test(config.environment) ||
        (config.release !== undefined && !/^[a-zA-Z0-9@._+-]{1,200}$/u.test(config.release)) ||
        (config.eventId !== undefined && !/^[a-f0-9]{32}$/u.test(config.eventId))) {
        throw new Error("custd: invalid error event configuration");
    }
    return {
        ...(config.eventId === undefined ? {} : { eventId: config.eventId }),
        platform: "javascript",
        exceptionType: safeExceptionType(request.error),
        frames: exceptionFrames(request.error),
        mode: request.mode === "unhandled" ? "unhandled" : "handled",
        environment: config.environment,
        ...(config.release === undefined ? {} : { release: config.release }),
        ...(request.correlationId && ulid.test(request.correlationId) ? { correlationId: request.correlationId } : {}),
    };
}
const maxCaptures = 20;
const defaultRefillPerMinute = 20;
const maxConcurrent = 4;
const maxFrames = 24;
const maxEnvelopeBytes = 16384;
const ulid = /^[0-7][0-9A-HJKMNP-TV-Z]{25}$/u;
const hex32 = /^[0-9a-f]{32}$/u;
const hex16 = /^[0-9a-f]{16}$/u;
const repoFramePath = /^(?!.*\.\.)(?:[A-Za-z0-9_.+[\]-]+\/)*[A-Za-z0-9_.+[\]-]{1,128}\.(?:go|[cm]?js|jsx|tsx?|bundle)$/u;
/** Native Custd collector with a refilling 20-event burst bucket. No persisted queue or retries. */
export class ErrorCaptureClient {
    constructor(config) {
        this.config = config;
        this.tokens = maxCaptures;
        this.concurrent = 0;
        const url = new URL(config.baseUrl);
        const local = ["localhost", "127.0.0.1", "[::1]", "host.docker.internal"].includes(url.hostname);
        if ((url.protocol !== "https:" && !(url.protocol === "http:" && local)) ||
            url.username ||
            url.password ||
            url.search ||
            url.hash ||
            url.pathname !== "/" ||
            !/^site_pk_[A-Za-z0-9_-]{32,128}$/u.test(config.writeKey) ||
            !/^[a-zA-Z0-9._-]{1,64}$/u.test(config.environment) ||
            (config.release !== undefined && !/^[a-zA-Z0-9@._+-]{1,200}$/u.test(config.release))) {
            throw new Error("custd: invalid error capture configuration");
        }
        this.origin = url.origin;
        this.send = config.fetch ?? globalThis.fetch.bind(globalThis);
        this.now = config.now ?? Date.now;
        const rate = config.refillPerMinute !== undefined && config.refillPerMinute >= 0
            ? config.refillPerMinute
            : defaultRefillPerMinute;
        this.refillPerMs = rate / 60000;
        this.lastRefillMs = this.now();
    }
    tryAcquire() {
        const current = this.now();
        const elapsed = Math.max(0, current - this.lastRefillMs);
        this.lastRefillMs = current;
        this.tokens = Math.min(maxCaptures, this.tokens + elapsed * this.refillPerMs);
        if (this.tokens < 1 || this.concurrent >= maxConcurrent)
            return false;
        this.tokens -= 1;
        this.concurrent += 1;
        return true;
    }
    /** Always resolves: optional diagnostics never changes the operation that failed. */
    async captureException(request) {
        return this.deliver(() => createErrorCaptureEvent(request, this.config));
    }
    /** Sends an exception-less message event matching Custd's rich error-occurred schema. */
    async captureMessage(request) {
        if (!request.message || typeof request.message !== "string")
            return { outcome: "rejected" };
        if (!this.tryAcquire())
            return { outcome: "limited" };
        try {
            const id = createOpaqueEventId();
            const tags = { ...(request.tags ?? {}) };
            if (request.correlationId && ulid.test(request.correlationId))
                tags.correlation_id = request.correlationId;
            if (request.commit && /^[0-9a-f]{7,40}$/iu.test(request.commit))
                tags.commit = request.commit;
            const contexts = { ...(request.contexts ?? {}) };
            if (request.traceId && hex32.test(request.traceId)) {
                contexts.trace = {
                    ...(contexts.trace ?? {}),
                    trace_id: request.traceId,
                    ...(request.spanId && hex16.test(request.spanId) ? { span_id: request.spanId } : {}),
                };
            }
            const event = {
                event_id: id,
                timestamp: new Date(this.now()).toISOString(),
                platform: "javascript",
                level: request.level ?? "info",
                message: request.message.slice(0, 4096),
                environment: this.config.environment,
                release: this.config.release,
                sdk: { name: "custd.javascript", version: SDK_VERSION },
                exception: { values: [] },
            };
            if (Object.keys(tags).length > 0)
                event.tags = tags;
            if (Object.keys(contexts).length > 0)
                event.contexts = contexts;
            if (request.breadcrumbs?.length)
                event.breadcrumbs = { values: request.breadcrumbs };
            if (request.extra && Object.keys(request.extra).length > 0)
                event.extra = request.extra;
            return await this.sendEnvelope(id, event);
        }
        catch {
            return { outcome: "unavailable" };
        }
        finally {
            this.concurrent -= 1;
        }
    }
    /**
     * Relay one event an application formatted with createErrorCaptureEvent. The environment and
     * Site key are this client's own; its release replaces the event's when set. An unknown field
     * or an unsafe value is rejected without a request.
     */
    async captureEvent(event) {
        if (!validErrorCaptureEvent(event))
            return { outcome: "rejected" };
        return this.deliver(() => ({
            ...event,
            environment: this.config.environment,
            ...(this.config.release === undefined ? {} : { release: this.config.release }),
        }));
    }
    async deliver(format) {
        if (!this.tryAcquire())
            return { outcome: "limited" };
        try {
            const capture = format();
            const id = capture.eventId ?? createOpaqueEventId();
            const event = {
                event_id: id,
                timestamp: new Date(this.now()).toISOString(),
                platform: capture.platform,
                level: "error",
                environment: capture.environment,
                release: capture.release,
                sdk: { name: "custd.javascript", version: SDK_VERSION },
                tags: capture.correlationId ? { correlation_id: capture.correlationId } : undefined,
                exception: {
                    values: [
                        {
                            type: capture.exceptionType,
                            mechanism: { handled: capture.mode !== "unhandled" },
                            stacktrace: { frames: capture.frames },
                        },
                    ],
                },
            };
            return await this.sendEnvelope(id, event);
        }
        catch {
            return { outcome: "unavailable" };
        }
        finally {
            this.concurrent -= 1;
        }
    }
    async sendEnvelope(id, event) {
        const header = {
            event_id: id,
            dsn: `${this.origin.replace("://", `://${this.config.writeKey}@`)}/api/v1/errors/1`,
        };
        const body = [JSON.stringify(header), '{"type":"event"}', JSON.stringify(event)].join("\n");
        if (new TextEncoder().encode(body).length > maxEnvelopeBytes)
            return { outcome: "limited" };
        const response = await this.send(`${this.origin}/api/v1/errors/api/1/envelope/`, {
            method: "POST",
            body,
            headers: { "Content-Type": "text/plain" },
            credentials: "omit",
            redirect: "error",
            referrerPolicy: "no-referrer",
            signal: AbortSignal.timeout(2000),
        });
        return { outcome: response.ok ? "accepted" : "rejected", status: response.status };
    }
}
function createOpaqueEventId() {
    if (typeof globalThis.crypto?.randomUUID === "function") {
        return globalThis.crypto.randomUUID().replace(/-/gu, "");
    }
    return Array.from({ length: 32 }, () => Math.floor(Math.random() * 16).toString(16)).join("");
}
const eventFields = new Set([
    "eventId",
    "platform",
    "exceptionType",
    "frames",
    "mode",
    "environment",
    "release",
    "correlationId",
]);
const frameFields = new Set(["filename", "function", "lineno", "colno"]);
const integerWithin = (value, low, high) => typeof value === "number" && Number.isInteger(value) && value >= low && value <= high;
const optionalMatch = (value, pattern) => value === undefined || (typeof value === "string" && pattern.test(value));
/** The relay boundary check: the declared type is not trusted, because the value arrived as JSON. */
function validErrorCaptureEvent(value) {
    if (typeof value !== "object" || value === null)
        return false;
    const event = value;
    return (Object.keys(event).every((field) => eventFields.has(field)) &&
        (event.platform === "javascript" || event.platform === "go") &&
        (event.mode === "handled" || event.mode === "unhandled") &&
        typeof event.exceptionType === "string" &&
        /^[A-Za-z_$][A-Za-z0-9_$.]{0,127}$/u.test(event.exceptionType) &&
        typeof event.environment === "string" &&
        /^[a-zA-Z0-9._-]{1,64}$/u.test(event.environment) &&
        optionalMatch(event.release, /^[a-zA-Z0-9@._+-]{1,200}$/u) &&
        optionalMatch(event.eventId, /^[a-f0-9]{32}$/u) &&
        optionalMatch(event.correlationId, ulid) &&
        Array.isArray(event.frames) &&
        event.frames.length <= maxFrames &&
        event.frames.every(validErrorFrame));
}
function validErrorFrame(value) {
    if (typeof value !== "object" || value === null)
        return false;
    const frame = value;
    return (Object.keys(frame).every((field) => frameFields.has(field)) &&
        typeof frame.filename === "string" &&
        frame.filename.length <= 256 &&
        repoFramePath.test(frame.filename) &&
        optionalMatch(frame.function, /^[A-Za-z0-9_.$/<>()[\]-]{1,200}$/u) &&
        integerWithin(frame.lineno, 1, 1000000) &&
        (frame.colno === undefined || integerWithin(frame.colno, 0, 2147483647)));
}
function safeExceptionType(error) {
    return error instanceof Error && /^[A-Za-z_$][A-Za-z0-9_$.]{0,127}$/u.test(error.name) ? error.name : "Error";
}
/** Drop the message line and retain only bounded code locations, never full URLs or local paths. */
function exceptionFrames(error) {
    if (!(error instanceof Error) || typeof error.stack !== "string")
        return [];
    return error.stack
        .slice(0, 32768)
        .split("\n")
        .slice(1, maxFrames + 1)
        .flatMap((line) => {
        const location = line.match(/(?:\(|@|\s)((?:https?:\/\/|file:\/\/|\/)?[^\s]+):(\d+):(\d+)\)?$/u);
        if (!location)
            return [];
        const path = location[1].replace(/[?#].*$/u, "");
        let filename;
        try {
            filename = decodeURIComponent(path.split(/[\\/]/u).pop() ?? "");
        }
        catch {
            return [];
        }
        if (!filename || !/^[A-Za-z0-9_.+[\]-]{1,128}\.(?:[cm]?js|jsx|tsx?|bundle)$/u.test(filename))
            return [];
        return [
            {
                filename,
                lineno: Math.min(Number(location[2]), 1000000),
                colno: Math.min(Number(location[3]), 2147483647),
            },
        ];
    })
        .reverse();
}
/** Install once at the application boundary; close it when that application unmounts. */
export function installBrowserErrorCapture(client) {
    const onError = (event) => {
        void client.captureException({ error: event.error, mode: "unhandled" });
    };
    const onRejection = (event) => {
        void client.captureException({ error: event.reason, mode: "unhandled" });
    };
    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onRejection);
    return () => {
        window.removeEventListener("error", onError);
        window.removeEventListener("unhandledrejection", onRejection);
    };
}
/** Capture delivery remains bounded by the caller; native error handling always runs. */
export function installNativeErrorCapture(source, capture) {
    const original = source.getGlobalHandler();
    const handler = (error, fatal) => {
        try {
            void Promise.resolve(capture({ error, mode: "unhandled" })).catch(() => undefined);
        }
        catch {
            // Optional capture cannot prevent the native handler from reporting the failure.
        }
        original(error, fatal);
    };
    source.setGlobalHandler(handler);
    return () => {
        if (source.getGlobalHandler() === handler)
            source.setGlobalHandler(original);
    };
}
/** Capture unhandled promise rejections in React Native / Hermes without crashing or patching globals. */
export function installNativeUnhandledRejectionCapture(tracker, capture) {
    tracker.enable({
        allRejections: true,
        onUnhandled: (_id, error) => {
            try {
                void Promise.resolve(capture({ error, mode: "unhandled" })).catch(() => undefined);
            }
            catch {
                // Optional capture cannot disrupt native promise rejection handling.
            }
        },
    });
    return () => {
        tracker.disable();
    };
}

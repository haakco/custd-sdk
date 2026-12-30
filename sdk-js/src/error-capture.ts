import { type ErrorResendOptions, type ErrorSendAnswer, errorResender } from "./error-resend.js";
import { SDK_VERSION } from "./version.js";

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
export function createErrorCaptureConfigFromEnv(overrides: ErrorCaptureEnvOptions = {}): ErrorCaptureConfig {
  const { env: customEnv, ...rest } = overrides;
  const source =
    customEnv ?? (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env ?? {};
  const writeKey = (rest.writeKey ?? source.CUSTD_ERROR_WRITE_KEY ?? "").trim();
  if (!writeKey) throw new Error("custd: CUSTD_ERROR_WRITE_KEY is required");
  const baseUrl = (rest.baseUrl ?? source.CUSTD_API_URL ?? "").trim();
  const environment = (rest.environment ?? "").trim() || "production";
  return { ...rest, baseUrl, writeKey, environment };
}

/** Constructs an ErrorCaptureClient from server environment defaults with optional overrides. */
export function createErrorCaptureClientFromEnv(overrides: ErrorCaptureEnvOptions = {}): ErrorCaptureClient {
  return new ErrorCaptureClient(createErrorCaptureConfigFromEnv(overrides));
}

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

export const BROWSER_CAPTURE_MECHANISMS = {
  windowError: "auto.browser.global_handlers.onerror",
  unhandledRejection: "auto.browser.global_handlers.onunhandledrejection",
} as const;

export type BrowserCaptureMechanism = (typeof BROWSER_CAPTURE_MECHANISMS)[keyof typeof BROWSER_CAPTURE_MECHANISMS];

const browserCaptureMechanismValues = new Set<string>(Object.values(BROWSER_CAPTURE_MECHANISMS));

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
export function createErrorCaptureEvent(
  request: CaptureExceptionRequest,
  config: ErrorCaptureEventConfig,
): ErrorCaptureEvent {
  return formatErrorCaptureEvent(request, config, exceptionFrames(request.error));
}

function formatErrorCaptureEvent(
  request: CaptureExceptionRequest,
  config: ErrorCaptureEventConfig,
  frames: ErrorFrame[],
): ErrorCaptureEvent {
  if (
    !/^[a-zA-Z0-9._-]{1,64}$/u.test(config.environment) ||
    (config.release !== undefined && !/^[a-zA-Z0-9@._+-]{1,200}$/u.test(config.release)) ||
    (config.eventId !== undefined && !/^[a-f0-9]{32}$/u.test(config.eventId)) ||
    (request.userKeyHash !== undefined && !hex64.test(request.userKeyHash))
  ) {
    throw new Error("custd: invalid error event configuration");
  }
  const message = config.includeErrorMessage ? scrubErrorMessage(extractErrorMessage(request.error)) : "";
  return {
    ...(config.eventId === undefined ? {} : { eventId: config.eventId }),
    platform: "javascript",
    exceptionType: safeExceptionType(request.error),
    frames,
    mode: request.mode === "unhandled" ? "unhandled" : "handled",
    environment: config.environment,
    ...(config.release === undefined ? {} : { release: config.release }),
    ...(request.correlationId && ulid.test(request.correlationId) ? { correlationId: request.correlationId } : {}),
    ...(request.userKeyHash === undefined ? {} : { userKeyHash: request.userKeyHash }),
    ...traceOf(request),
    ...(message ? { message } : {}),
  };
}

function traceOf({ traceId, spanId }: CaptureExceptionRequest): Pick<ErrorCaptureEvent, "traceId" | "spanId"> {
  if (!traceId || !hex32.test(traceId)) return {};
  return spanId && hex16.test(spanId) ? { traceId, spanId } : { traceId };
}

/** Pure lowercase SHA-256 hex digest of a trimmed non-empty user key (no node:crypto import). */
export function hashUserKey(key: string): string {
  const trimmed = key.trim();
  if (!trimmed) throw new Error("custd: user key must not be empty");
  return sha256Hex(new TextEncoder().encode(trimmed));
}

const maxCaptures = 20;
const defaultRefillPerMinute = 20;
const maxConcurrent = 4;
const maxFrames = 24;
const maxFramePathChars = 256;
const maxEnvelopeBytes = 16_384;
const maxScrubInputChars = 4_096;
const maxErrorMessageChars = 1_024;
const ulid = /^[0-7][0-9A-HJKMNP-TV-Z]{25}$/u;
const commitSha = /^[0-9a-f]{7,40}$/iu;
const hex64 = /^[a-f0-9]{64}$/u;
const hex32 = /^[0-9a-f]{32}$/u;
const hex16 = /^[0-9a-f]{16}$/u;
const scrubEmail = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/gu;
const scrubAuthorization =
  /\b((?:proxy-)?authorization\\?["']?\s*[:=]>?\s*)(?:"[^"]*"|'[^']*'|\\?["']?(?:(?:bearer|basic|digest|negotiate|token|apikey)\s+)?[^\s"',;&)\\]+)/giu;
const scrubBearer = /\b(bearer)\s+[^\s"',;]+/giu;
const scrubUrlQuery = /([A-Za-z][A-Za-z0-9+.-]{1,30}:\/\/[^\s?"'<>`]*)\?[^\s"'<>`]+/gu;
const scrubPathQuery = /([A-Za-z0-9_/.~%-])\?[A-Za-z0-9_.%~[\]-]+=[^\s"'<>`]*/gu;
// Phone, location and query patterns are the same in every SDK; contract-fixtures/error-message-redaction.json proves it.
const scrubLocation =
  /(^|[^A-Za-z0-9_.])(?:[-+]?[0-9]{1,3}\.[0-9]{4,}(?:\s{0,3},\s{0,3}|\s{1,3})[-+]?[0-9]{1,3}\.[0-9]{2,}|[-+]?[0-9]{1,3}\.[0-9]{2,}(?:\s{0,3},\s{0,3}|\s{1,3})[-+]?[0-9]{1,3}\.[0-9]{4,})\b/gu;
const scrubInternationalPhone =
  /(^|[^A-Za-z0-9_.+-])(?:\+[1-9][0-9]{0,2}[ -]?\([0-9]{1,4}\)[ -]?[0-9]{2,4}(?:[ -][0-9]{2,7}){1,4}|\+[1-9][0-9]{0,2}\)?[ -](?:[0-9]{1,4}(?:[ -][0-9]{2,4}){2,4}|[0-9]{2,4}[ -][0-9]{4,9}|[0-9]{7,12})|\+[2-9][0-9]{3,6}(?:(?:[ -][0-9]{3,4}){2}|[ -][0-9]{5,9})|\+1[2-9][0-9]{2}[ -][0-9]{3}[ -][0-9]{4})\b/gu;
const scrubNationalPhone =
  /(^|[^A-Za-z0-9_.+-])(?:\(?0[0-9]{1,4}\)?[ -][0-9]{3,4}[ -][0-9]{3,4}|\(?0[0-9]{2,4}\)?[ -][0-9]{6,9}|0[1-9](?:[ -][0-9]{2}){4}|(?:\([0-9]{3}\) ?|[0-9]{3}[ -])[0-9]{3}[ -][0-9]{4})\b/gu;
const loneSurrogate = /[\uD800-\uDFFF]/gu;
const scrubApiKey = /\b(?:site_pk_|sk_live_|sk_test_|pk_live_|pk_test_|custd_|gh[pousr]_|AKIA)[A-Za-z0-9_-]{8,}/gu;
const scrubSecret =
  /\b(password|passwd|pwd|secret|token|api[_-]?key|apikey|access[_-]?token|refresh[_-]?token|cookie|set-cookie|client[_-]?secret|private[_-]?key|dsn|credential)\s*([=:])\s*(?:"[^"]*"|'[^']*'|[^\s,;&)]+)/giu;
const scrubDigits = /\d{8,}/gu;
const repoFramePath =
  /^(?!.*\.\.)(?:[A-Za-z0-9_.+[\]-]+\/)*[A-Za-z0-9_.+[\]-]{1,128}\.(?:go|[cm]?js|jsx|tsx?|bundle)$/u;
const repoFolderPath = /^(?!(?:.*\/)?\.{1,2}(?:\/|$))(?:[A-Za-z0-9_.+[\]-]+\/)*[A-Za-z0-9_.+[\]-]+$/u;

/**
 * Native Custd collector with a refilling 20-event burst bucket. A report that got no answer, 429 or 5xx is sent again
 * in the background, at most three times. Nothing is stored on the device.
 */
export class ErrorCaptureClient {
  private readonly origin: string;
  private readonly send: typeof fetch;
  private readonly now: () => number;
  private readonly refillPerMs: number;
  private tokens = maxCaptures;
  private lastRefillMs: number;
  private concurrent = 0;

  constructor(private readonly config: ErrorCaptureConfig) {
    const url = new URL(config.baseUrl);
    const local = ["localhost", "127.0.0.1", "[::1]", "host.docker.internal"].includes(url.hostname);
    if (
      (url.protocol !== "https:" && !(url.protocol === "http:" && local)) ||
      url.username ||
      url.password ||
      url.search ||
      url.hash ||
      url.pathname !== "/" ||
      !/^site_pk_[A-Za-z0-9_-]{32,128}$/u.test(config.writeKey) ||
      !/^[a-zA-Z0-9._-]{1,64}$/u.test(config.environment) ||
      (config.release !== undefined && !/^[a-zA-Z0-9@._+-]{1,200}$/u.test(config.release))
    ) {
      throw new Error("custd: invalid error capture configuration");
    }
    this.origin = url.origin;
    this.send = config.fetch ?? globalThis.fetch.bind(globalThis);
    this.now = config.now ?? Date.now;
    const rate =
      config.refillPerMinute !== undefined && config.refillPerMinute >= 0
        ? config.refillPerMinute
        : defaultRefillPerMinute;
    this.refillPerMs = rate / 60_000;
    this.lastRefillMs = this.now();
  }

  private tryAcquire(): boolean {
    const current = this.now();
    const elapsed = Math.max(0, current - this.lastRefillMs);
    this.lastRefillMs = current;
    this.tokens = Math.min(maxCaptures, this.tokens + elapsed * this.refillPerMs);
    if (this.tokens < 1 || this.concurrent >= maxConcurrent) return false;
    this.tokens -= 1;
    this.concurrent += 1;
    return true;
  }

  /** Always resolves: optional diagnostics never changes the operation that failed. */
  async captureException(request: CaptureExceptionRequest, resend?: ErrorResendOptions): Promise<ErrorCaptureResult> {
    if (request.userKeyHash !== undefined && !hex64.test(request.userKeyHash)) {
      return { outcome: "rejected" };
    }
    const { commit, repoRoot, repoPath } = this.config;
    const mechanismType =
      request.mechanismType !== undefined && browserCaptureMechanismValues.has(request.mechanismType)
        ? request.mechanismType
        : undefined;
    return this.deliver(
      () =>
        formatErrorCaptureEvent(
          request,
          this.config,
          exceptionFrames(request.error, repositoryFolder(repoRoot, repoPath)),
        ),
      resend,
      commit !== undefined && commitSha.test(commit) ? commit : undefined,
      mechanismType,
    );
  }

  /** Sends an exception-less message event matching Custd's rich error-occurred schema when includeErrorMessage is enabled. */
  async captureMessage(request: CaptureMessageRequest, resend?: ErrorResendOptions): Promise<ErrorCaptureResult> {
    if (
      !this.config.includeErrorMessage ||
      !request.message ||
      typeof request.message !== "string" ||
      (request.userKeyHash !== undefined && !hex64.test(request.userKeyHash))
    ) {
      return { outcome: "rejected" };
    }
    if (!this.tryAcquire()) return { outcome: "limited" };
    try {
      const id = createOpaqueEventId();
      const tags: Record<string, string> = { ...(request.tags ?? {}) };
      if (request.correlationId && ulid.test(request.correlationId)) tags.correlation_id = request.correlationId;
      if (request.commit && commitSha.test(request.commit)) tags.commit = request.commit;
      const contexts: Record<string, Record<string, unknown>> = { ...(request.contexts ?? {}) };
      if (request.traceId && hex32.test(request.traceId)) {
        contexts.trace = {
          ...(contexts.trace ?? {}),
          trace_id: request.traceId,
          ...(request.spanId && hex16.test(request.spanId) ? { span_id: request.spanId } : {}),
        };
      }
      const event: Record<string, unknown> = {
        event_id: id,
        timestamp: new Date(this.now()).toISOString(),
        platform: "javascript",
        level: request.level ?? "info",
        message: scrubErrorMessage(request.message),
        environment: this.config.environment,
        release: this.config.release,
        sdk: { name: "custd.javascript", version: SDK_VERSION },
        exception: { values: [] },
      };
      if (request.userKeyHash !== undefined) event.user = { id: request.userKeyHash };
      if (Object.keys(tags).length > 0) event.tags = tags;
      if (Object.keys(contexts).length > 0) event.contexts = contexts;
      if (request.breadcrumbs?.length) event.breadcrumbs = { values: request.breadcrumbs };
      if (request.extra && Object.keys(request.extra).length > 0) event.extra = request.extra;
      return await this.sendEnvelope(id, event, resend);
    } catch {
      return { outcome: "unavailable" };
    } finally {
      this.concurrent -= 1;
    }
  }

  /**
   * Relay one event an application formatted with createErrorCaptureEvent. The environment and
   * Site key are this client's own; its release replaces the event's when set. An unknown field
   * or an unsafe value is rejected without a request. Its message is scrubbed again, and dropped
   * unless this client has includeErrorMessage.
   */
  async captureEvent(event: ErrorCaptureEvent, resend?: ErrorResendOptions): Promise<ErrorCaptureResult> {
    if (!validErrorCaptureEvent(event)) return { outcome: "rejected" };
    return this.deliver(
      () => ({
        ...event,
        message: this.config.includeErrorMessage ? scrubErrorMessage(event.message ?? "") : undefined,
        environment: this.config.environment,
        ...(this.config.release === undefined ? {} : { release: this.config.release }),
      }),
      resend,
    );
  }

  private async deliver(
    format: () => ErrorCaptureEvent,
    resend?: ErrorResendOptions,
    commit?: string,
    mechanismType?: BrowserCaptureMechanism,
  ): Promise<ErrorCaptureResult> {
    if (!this.tryAcquire()) return { outcome: "limited" };
    try {
      const capture = format();
      const id = capture.eventId ?? createOpaqueEventId();
      const message = capture.message || undefined;
      const tags = {
        ...(capture.correlationId ? { correlation_id: capture.correlationId } : {}),
        ...(commit === undefined ? {} : { commit }),
      };
      const event = {
        event_id: id,
        timestamp: new Date(this.now()).toISOString(),
        platform: capture.platform,
        level: "error",
        ...(message === undefined ? {} : { message }),
        environment: capture.environment,
        release: capture.release,
        sdk: { name: "custd.javascript", version: SDK_VERSION },
        ...(capture.userKeyHash === undefined ? {} : { user: { id: capture.userKeyHash } }),
        ...(Object.keys(tags).length > 0 ? { tags } : {}),
        ...(capture.traceId === undefined
          ? {}
          : {
              contexts: {
                trace: {
                  trace_id: capture.traceId,
                  ...(capture.spanId === undefined ? {} : { span_id: capture.spanId }),
                },
              },
            }),
        exception: {
          values: [
            {
              type: capture.exceptionType,
              ...(message === undefined ? {} : { value: message }),
              mechanism: {
                ...(mechanismType === undefined ? {} : { type: mechanismType }),
                handled: capture.mode !== "unhandled",
              },
              stacktrace: { frames: capture.frames },
            },
          ],
        },
      };
      return await this.sendEnvelope(id, event, resend);
    } catch {
      return { outcome: "unavailable" };
    } finally {
      this.concurrent -= 1;
    }
  }

  private async sendEnvelope(
    id: string,
    event: Record<string, unknown>,
    resend?: ErrorResendOptions,
  ): Promise<ErrorCaptureResult> {
    const header = {
      event_id: id,
      dsn: `${this.origin.replace("://", `://${this.config.writeKey}@`)}/api/v1/errors/1`,
    };
    const body = [JSON.stringify(header), '{"type":"event"}', JSON.stringify(event)].join("\n");
    if (new TextEncoder().encode(body).length > maxEnvelopeBytes) return { outcome: "limited" };
    const post = (isClosing: boolean) => this.post(body, isClosing);
    const answer = await post(false);
    const { status } = answer;
    const willResend = errorResender.offer(answer, post, resend) ? { willResend: true as const } : {};
    if (status === undefined) return { outcome: "unavailable", ...willResend };
    return { outcome: status >= 200 && status < 300 ? "accepted" : "rejected", status, ...willResend };
  }

  private async post(body: string, keepalive: boolean): Promise<ErrorSendAnswer> {
    try {
      const response = await this.send(`${this.origin}/api/v1/errors/api/1/envelope/`, {
        method: "POST",
        body,
        headers: { "Content-Type": "text/plain" },
        credentials: "omit",
        // Workers refuse "error". With "manual" a redirect is not followed, and its answer is not a success.
        redirect: "manual",
        referrerPolicy: "no-referrer",
        signal: AbortSignal.timeout(2000),
        ...(keepalive ? { keepalive } : {}),
      });
      return { status: response.status, retryAfter: response.headers.get("Retry-After") };
    } catch {
      return {};
    }
  }
}

export function createOpaqueEventId(): string {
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
  "userKeyHash",
  "message",
  "traceId",
  "spanId",
]);
const frameFields = new Set(["filename", "function", "lineno", "colno", "in_app"]);
const integerWithin = (value: unknown, low: number, high: number): boolean =>
  typeof value === "number" && Number.isInteger(value) && value >= low && value <= high;
const optionalMatch = (value: unknown, pattern: RegExp): boolean =>
  value === undefined || (typeof value === "string" && pattern.test(value));

/** Counts code points, as every SDK does; a code point is at most two UTF-16 units. */
const optionalMessage = (value: unknown): boolean =>
  value === undefined ||
  (typeof value === "string" &&
    value.length <= maxErrorMessageChars * 2 &&
    Array.from(value).length <= maxErrorMessageChars);

/** The relay boundary check: the declared type is not trusted, because the value arrived as JSON. */
function validErrorCaptureEvent(value: unknown): value is ErrorCaptureEvent {
  if (typeof value !== "object" || value === null) return false;
  const event = value as Record<string, unknown>;
  return (
    Object.keys(event).every((field) => eventFields.has(field)) &&
    (event.platform === "javascript" || event.platform === "go") &&
    (event.mode === "handled" || event.mode === "unhandled") &&
    typeof event.exceptionType === "string" &&
    /^[A-Za-z_$][A-Za-z0-9_$.]{0,127}$/u.test(event.exceptionType) &&
    typeof event.environment === "string" &&
    /^[a-zA-Z0-9._-]{1,64}$/u.test(event.environment) &&
    optionalMatch(event.release, /^[a-zA-Z0-9@._+-]{1,200}$/u) &&
    optionalMatch(event.eventId, /^[a-f0-9]{32}$/u) &&
    optionalMatch(event.correlationId, ulid) &&
    optionalMatch(event.userKeyHash, hex64) &&
    optionalMatch(event.traceId, hex32) &&
    optionalMatch(event.spanId, hex16) &&
    optionalMessage(event.message) &&
    Array.isArray(event.frames) &&
    event.frames.length <= maxFrames &&
    event.frames.every(validErrorFrame)
  );
}

function validErrorFrame(value: unknown): boolean {
  if (typeof value !== "object" || value === null) return false;
  const frame = value as Record<string, unknown>;
  return (
    Object.keys(frame).every((field) => frameFields.has(field)) &&
    typeof frame.filename === "string" &&
    safeFramePath(frame.filename) &&
    optionalMatch(frame.function, frameFunction) &&
    (frame.in_app === undefined || typeof frame.in_app === "boolean") &&
    integerWithin(frame.lineno, 1, 1_000_000) &&
    (frame.colno === undefined || integerWithin(frame.colno, 0, 2_147_483_647))
  );
}

/** The function names every SDK's relay accepts. */
const frameFunction = /^[A-Za-z0-9_.$*/#<>(){}[\]-]{1,200}$/u;
/** Dependencies as npm, pnpm and Yarn install them. */
const dependencyFolder = /(?:^|[\\/])(?:node_modules|\.yarn)[\\/]/u;

/**
 * The function of one stack line, as V8, Hermes, Firefox and Safari write it: `Case.close`. It leaves out the marks of
 * a constructor, an async call and an alias. Undefined for an anonymous function.
 */
export function stackLineFunction(line: string): string | undefined {
  const text = line.trim();
  const name = text.startsWith("at ")
    ? text.match(/^at (?:async )?(?:new )?([^\s]+)(?: \[as [^\]]+\])? \(/u)?.[1]
    : text.match(/^(?:async\*)?([^@\s]+)@/u)?.[1];
  if (!name || !/^[A-Za-z_$#]/u.test(name) || !frameFunction.test(name) || /(?:^|\.)<?anonymous>?$/u.test(name)) {
    return undefined;
  }
  return name;
}

const safeFramePath = (path: string): boolean => path.length <= maxFramePathChars && repoFramePath.test(path);

function safeExceptionType(error: unknown): string {
  return error instanceof Error && /^[A-Za-z_$][A-Za-z0-9_$.]{0,127}$/u.test(error.name) ? error.name : "Error";
}

interface RepositoryFolder {
  /** The local folder, with a trailing slash. */
  root: string;
  /** Its path in the repository: empty, or with a trailing slash. */
  prefix: string;
}

function repositoryFolder(repoRoot = "", repoPath = ""): RepositoryFolder | undefined {
  const root = repoRoot.trim().replace(/\\/gu, "/").replace(/\/+$/u, "");
  if (!root) return undefined;
  const folder = repoPath.trim().replace(/\/+$/u, "");
  return { root: `${root}/`, prefix: repoFolderPath.test(folder) ? `${folder}/` : "" };
}

/** The path of a file inside the repository folder; undefined for browser URLs and for files outside it. */
function repositoryPath(location: string, folder: RepositoryFolder | undefined): string | undefined {
  if (!folder) return undefined;
  const file = location.startsWith("file://")
    ? decodeURIComponent(location.slice("file://".length)).replace(/^\/(?=[A-Za-z]:\/)/u, "")
    : location.replace(/\\/gu, "/");
  if (!file.startsWith(folder.root)) return undefined;
  const path = `${folder.prefix}${file.slice(folder.root.length)}`;
  return safeFramePath(path) ? path : undefined;
}

/** Drop the message line and retain only bounded code locations, never full URLs or local paths. */
function exceptionFrames(error: unknown, folder?: RepositoryFolder): ErrorFrame[] {
  if (!(error instanceof Error) || typeof error.stack !== "string") return [];
  return error.stack
    .slice(0, 32_768)
    .split("\n")
    .slice(1, maxFrames + 1)
    .flatMap((line) => {
      const location = line.match(/(?:\(|@|\s\(?)((?:https?:\/\/|file:\/\/|\/)?[^\s]+):(\d+):(\d+)\)?$/u);
      if (!location) return [];
      const path = location[1].replace(/[?#].*$/u, "");
      let filename: string;
      let inRepository: string | undefined;
      try {
        filename = decodeURIComponent(path.split(/[\\/]/u).pop() ?? "");
        inRepository = repositoryPath(path, folder);
      } catch {
        return [];
      }
      if (!filename || !/^[A-Za-z0-9_.+[\]-]{1,128}\.(?:[cm]?js|jsx|tsx?|bundle)$/u.test(filename)) return [];
      // Metro serves the application's own bundle from the folder of its entry package.
      const isDependency = dependencyFolder.test(path) && !filename.endsWith(".bundle");
      const name = stackLineFunction(line);
      return [
        {
          filename: inRepository ?? filename,
          ...(name === undefined ? {} : { function: name }),
          lineno: Math.min(Number(location[2]), 1_000_000),
          colno: Math.min(Number(location[3]), 2_147_483_647),
          ...(isDependency || inRepository !== undefined ? { in_app: !isDependency } : {}),
        },
      ];
    })
    .reverse();
}

/** Install once at the application boundary; close it when that application unmounts. */
export function installBrowserErrorCapture(client: Pick<ErrorCaptureClient, "captureException">): () => void {
  const onError = (event: ErrorEvent) => {
    if (event.error == null) return;
    void client.captureException({
      error: event.error,
      mode: "unhandled",
      mechanismType: BROWSER_CAPTURE_MECHANISMS.windowError,
    });
  };
  const onRejection = (event: PromiseRejectionEvent) => {
    void client.captureException({
      error: event.reason,
      mode: "unhandled",
      mechanismType: BROWSER_CAPTURE_MECHANISMS.unhandledRejection,
    });
  };
  window.addEventListener("error", onError);
  window.addEventListener("unhandledrejection", onRejection);
  return () => {
    window.removeEventListener("error", onError);
    window.removeEventListener("unhandledrejection", onRejection);
  };
}

export type NativeErrorHandler = (error: unknown, fatal?: boolean) => void;

/** React Native ErrorUtils-shaped seam; no native dependencies or global patching. */
export interface NativeErrorSource {
  getGlobalHandler(): NativeErrorHandler;
  setGlobalHandler(handler: NativeErrorHandler): void;
}

/** Capture delivery remains bounded by the caller; native error handling always runs. */
export function installNativeErrorCapture(
  source: NativeErrorSource,
  capture: (request: CaptureExceptionRequest) => unknown,
): () => void {
  const original = source.getGlobalHandler();
  const handler: NativeErrorHandler = (error, fatal) => {
    try {
      void Promise.resolve(capture({ error, mode: "unhandled" })).catch(() => undefined);
    } catch {
      // Optional capture cannot prevent the native handler from reporting the failure.
    }
    original(error, fatal);
  };
  source.setGlobalHandler(handler);
  return () => {
    if (source.getGlobalHandler() === handler) source.setGlobalHandler(original);
  };
}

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
export function installNativeUnhandledRejectionCapture(
  tracker: NativeRejectionTracker,
  capture: (request: CaptureExceptionRequest) => unknown,
): () => void {
  tracker.enable({
    allRejections: true,
    onUnhandled: (_id, error) => {
      try {
        void Promise.resolve(capture({ error, mode: "unhandled" })).catch(() => undefined);
      } catch {
        // Optional capture cannot disrupt native promise rejection handling.
      }
    },
  });
  return () => {
    tracker.disable();
  };
}

function extractErrorMessage(error: unknown): string {
  if (error instanceof Error && typeof error.message === "string") return error.message;
  if (typeof error === "string") return error;
  return "";
}

function scrubErrorMessage(raw: string): string {
  if (!raw) return "";
  return raw
    .slice(0, maxScrubInputChars)
    .replace(scrubEmail, "[email]")
    .replace(scrubAuthorization, "$1[redacted]")
    .replace(scrubBearer, "$1 [redacted]")
    .replace(scrubApiKey, "[redacted]")
    .replace(scrubSecret, "$1$2[redacted]")
    .replace(scrubUrlQuery, "$1?[query]")
    .replace(scrubPathQuery, "$1?[query]")
    .replace(scrubLocation, "$1[location]")
    .replace(scrubInternationalPhone, "$1[phone]")
    .replace(scrubNationalPhone, "$1[phone]")
    .replace(scrubDigits, "[number]")
    .trim()
    .slice(0, maxErrorMessageChars)
    .replace(loneSurrogate, "\uFFFD");
}

const sha256K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98,
  0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786,
  0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8,
  0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13,
  0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819,
  0xd6990624, 0xf40e3585, 0x106aa070, 0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a,
  0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7,
  0xc67178f2,
]);

function sha256Hex(bytes: Uint8Array): string {
  const paddedLen = Math.ceil((bytes.length + 9) / 64) * 64;
  const buf = new Uint8Array(paddedLen);
  buf.set(bytes);
  buf[bytes.length] = 0x80;
  const view = new DataView(buf.buffer);
  const bitLen = bytes.length * 8;
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);

  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;
  const w = new Uint32Array(64);
  const rotr = (x: number, n: number) => (x >>> n) | (x << (32 - n));

  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i += 1) w[i] = view.getUint32(offset + i * 4, false);
    for (let i = 16; i < 64; i += 1) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }
    let [a, b, c, d, e, f, g, h] = [h0, h1, h2, h3, h4, h5, h6, h7];
    for (let i = 0; i < 64; i += 1) {
      const s1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + s1 + ch + sha256K[i] + w[i]) >>> 0;
      const s0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (s0 + maj) >>> 0;
      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }
    h0 = (h0 + a) >>> 0;
    h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0;
    h5 = (h5 + f) >>> 0;
    h6 = (h6 + g) >>> 0;
    h7 = (h7 + h) >>> 0;
  }
  return [h0, h1, h2, h3, h4, h5, h6, h7].map((v) => v.toString(16).padStart(8, "0")).join("");
}

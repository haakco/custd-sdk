import { createOpaqueEventId, stackLineFunction } from "./error-capture.js";
import { type ErrorSendAnswer, errorResender } from "./error-resend.js";
import type { MobileErrorFrame, MobileErrorMode, MobileErrorPayload, MobileErrorPlatform } from "./ingest-types.js";

export type MobileErrorCaptureConfig = {
  baseUrl: string;
  mobileKey: string;
  fetch?: typeof fetch;
  timeoutMs?: number;
};

/** `willResend` means that the client sends the report again by itself, so the application does not have to. */
export type MobileErrorCaptureResult =
  | { status: "accepted"; eventId: string }
  | { status: "rate_limited"; retryAfterSeconds: number; willResend?: true }
  | { status: "unauthorized" }
  | { status: "disabled"; willResend?: true }
  | { status: "failed"; httpStatus?: number; willResend?: true };

export type ReactNativeErrorUtils = {
  getGlobalHandler?: () => ((error: unknown, isFatal?: boolean) => void) | undefined;
  setGlobalHandler: (handler: (error: unknown, isFatal?: boolean) => void) => void;
};

export type ReactNativeRejectionTarget = {
  enable: (options: {
    allRejections: boolean;
    onUnhandled: (id: number, error: unknown) => void;
    onHandled?: (id: number) => void;
  }) => void;
  disable: () => void;
};

export type InstallReactNativeErrorCaptureOptions = {
  client: Pick<MobileErrorCaptureClient, "capture">;
  environment: string;
  release?: string;
  platform?: MobileErrorPlatform;
  globalErrorUtils?: ReactNativeErrorUtils;
  promiseRejectionTarget?: ReactNativeRejectionTarget;
  onResult?: (result: MobileErrorCaptureResult) => void;
  now?: () => number;
  dedupeWindowMs?: number;
};

export type CaptureStartupErrorOptions = {
  mode?: MobileErrorMode;
  correlationId?: string;
  userKeyHash?: string;
};

export type ReactNativeErrorCaptureHandle = {
  captureStartupError: (error: unknown, opts?: CaptureStartupErrorOptions) => Promise<MobileErrorCaptureResult | null>;
  uninstall: () => void;
};

const MOBILE_ERROR_INTAKE_PATH = "/api/v1/errors/mobile/intake";
const MOBILE_KEY_HEADER = "X-Custd-Mobile-Key";
const DEFAULT_TIMEOUT_MS = 2_000;
const DEFAULT_DEDUPE_WINDOW_MS = 5_000;
const MAX_DEDUPE_SIGNATURES = 100;
const MAX_FRAMES = 24;
const MAX_FILENAME_BYTES = 256;

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]", "host.docker.internal"]);
const VALID_PLATFORMS = new Set<string>(["javascript", "react-native", "ios", "android"]);
const VALID_MODES = new Set<string>(["handled", "unhandled"]);

const MOBILE_KEY_PATTERN = /^site_mk_[A-Za-z0-9_-]{32,128}$/u;
const EVENT_ID_PATTERN = /^[0-9a-f]{32}$/u;
const EXCEPTION_TYPE_PATTERN = /^[A-Za-z_$][A-Za-z0-9_$.]{0,127}$/u;
const ENVIRONMENT_PATTERN = /^[a-zA-Z0-9._-]{1,64}$/u;
const RELEASE_PATTERN = /^[a-zA-Z0-9@._+-]{1,200}$/u;
const CORRELATION_ID_PATTERN = /^[0-7][0-9A-HJKMNP-TV-Z]{25}$/u;
const USER_KEY_HASH_PATTERN = /^[0-9a-f]{64}$/u;
const FUNCTION_PATTERN = /^[A-Za-z0-9_.$<>:/[\]()+-]{1,128}$/u;
const STACK_LOCATION_PATTERN = /(?:\(|@|\s)((?:https?:\/\/|file:\/\/|\/)?[^\s]+?):(\d+)(?::(\d+))?\)?$/u;
const UTF8_ENCODER = new TextEncoder();

export class MobileErrorCaptureClient {
  private readonly endpoint: string;
  private readonly mobileKey: string;
  private readonly send: typeof fetch;
  private readonly timeoutMs: number;

  constructor(config: MobileErrorCaptureConfig) {
    if (typeof config.mobileKey !== "string" || !MOBILE_KEY_PATTERN.test(config.mobileKey)) {
      throw new Error("custd: mobileKey must be a valid site_mk_ mobile error key");
    }
    const origin = parseSafeOrigin(config.baseUrl);
    this.endpoint = `${origin}${MOBILE_ERROR_INTAKE_PATH}`;
    this.mobileKey = config.mobileKey;
    this.send = config.fetch ?? globalThis.fetch.bind(globalThis);
    this.timeoutMs =
      config.timeoutMs !== undefined && Number.isFinite(config.timeoutMs) && config.timeoutMs > 0
        ? config.timeoutMs
        : DEFAULT_TIMEOUT_MS;
  }

  /**
   * Validates and posts a strictly allowlisted mobile error payload.
   * Forbidden fields such as message, extra, user, request, and breadcrumbs are never sent.
   */
  async capture(payload: MobileErrorPayload): Promise<MobileErrorCaptureResult> {
    const eventId = payload.eventId ?? createOpaqueEventId();
    const body = JSON.stringify(buildAllowlistedMobileErrorPayload({ ...payload, eventId }));
    let response: Response | undefined;
    const post = async (): Promise<ErrorSendAnswer> => {
      response = await this.post(body);
      return { status: response?.status, retryAfter: response?.headers.get("Retry-After") };
    };
    const willResend = errorResender.offer(await post(), post);
    const result = response ? await mapMobileIntakeResponse(response, eventId) : { status: "failed" as const };
    if (!willResend || result.status === "accepted" || result.status === "unauthorized") return result;
    return { ...result, willResend };
  }

  private async post(body: string): Promise<Response | undefined> {
    try {
      return await this.send(this.endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          [MOBILE_KEY_HEADER]: this.mobileKey,
        },
        body,
        credentials: "omit",
        // Workers refuse "error". With "manual" a redirect is not followed, and its answer is not a success.
        redirect: "manual",
        referrerPolicy: "no-referrer",
        signal: AbortSignal.timeout(this.timeoutMs),
      });
    } catch {
      return undefined;
    }
  }
}

/**
 * Installs React Native unhandled error and optional promise-rejection capture using a
 * `MobileErrorCaptureClient`. Chains to any previous global error handler and deduplicates
 * repeated error instances or recent signatures.
 */
export function installReactNativeErrorCapture(
  options: InstallReactNativeErrorCaptureOptions,
): ReactNativeErrorCaptureHandle {
  const platform: MobileErrorPlatform = options.platform ?? "react-native";
  const now = options.now ?? Date.now;
  const dedupeWindowMs = options.dedupeWindowMs ?? DEFAULT_DEDUPE_WINDOW_MS;
  const seenObjects = new WeakSet<object>();
  const seenSignatures = new Map<string, number>();
  let uninstalled = false;

  const isDuplicate = (error: unknown, payload: MobileErrorPayload): boolean => {
    if (error !== null && (typeof error === "object" || typeof error === "function")) {
      if (seenObjects.has(error)) {
        return true;
      }
      seenObjects.add(error);
    }
    const timestamp = now();
    pruneExpiredSignatures(seenSignatures, timestamp, dedupeWindowMs);
    const first = payload.frames[0];
    const signature = `${payload.exceptionType}|${payload.mode}|${first.filename}:${first.lineno}:${first.colno ?? ""}`;
    const previous = seenSignatures.get(signature);
    if (previous !== undefined && timestamp - previous < dedupeWindowMs) {
      return true;
    }
    seenSignatures.set(signature, timestamp);
    return false;
  };

  const reportError = (error: unknown, opts?: CaptureStartupErrorOptions): Promise<MobileErrorCaptureResult | null> => {
    if (uninstalled) {
      return Promise.resolve(null);
    }
    const mode: MobileErrorMode = opts?.mode ?? "unhandled";
    let payload: MobileErrorPayload;
    try {
      payload = buildAllowlistedMobileErrorPayload({
        platform,
        exceptionType: safeExceptionType(error),
        frames: extractMobileErrorFrames(error),
        mode,
        environment: options.environment,
        ...(options.release === undefined ? {} : { release: options.release }),
        ...(opts?.correlationId === undefined ? {} : { correlationId: opts.correlationId }),
        ...(opts?.userKeyHash === undefined ? {} : { userKeyHash: opts.userKeyHash }),
      });
    } catch {
      return Promise.resolve(null);
    }
    if (isDuplicate(error, payload)) {
      return Promise.resolve(null);
    }
    return options.client
      .capture(payload)
      .then((result) => {
        options.onResult?.(result);
        return result;
      })
      .catch(() => {
        const failed: MobileErrorCaptureResult = { status: "failed" };
        options.onResult?.(failed);
        return failed;
      });
  };

  const errorUtils = options.globalErrorUtils ?? (globalThis as { ErrorUtils?: ReactNativeErrorUtils }).ErrorUtils;
  const previousHandler = errorUtils?.getGlobalHandler?.();
  const installedHandler = (error: unknown, isFatal?: boolean): void => {
    void reportError(error, { mode: "unhandled" });
    previousHandler?.(error, isFatal);
  };
  errorUtils?.setGlobalHandler(installedHandler);

  const rejectionTarget = options.promiseRejectionTarget;
  rejectionTarget?.enable({
    allRejections: true,
    onUnhandled: (_id, error) => {
      void reportError(error, { mode: "unhandled" });
    },
  });

  return {
    captureStartupError: (error, opts) => reportError(error, { mode: opts?.mode ?? "handled", ...opts }),
    uninstall: () => {
      if (uninstalled) {
        return;
      }
      uninstalled = true;
      if (errorUtils && (!errorUtils.getGlobalHandler || errorUtils.getGlobalHandler() === installedHandler)) {
        if (previousHandler) {
          errorUtils.setGlobalHandler(previousHandler);
        }
      }
      rejectionTarget?.disable();
    },
  };
}

/**
 * Picks and validates only the allowlisted fields expected by `POST /api/v1/errors/mobile/intake`.
 */
export function buildAllowlistedMobileErrorPayload(input: MobileErrorPayload): MobileErrorPayload {
  validateMetadata(input);
  const frames = validateFrames(input.frames);
  const sanitized: MobileErrorPayload = {
    platform: input.platform,
    exceptionType: input.exceptionType,
    frames,
    mode: input.mode,
    environment: input.environment,
  };
  if (input.eventId !== undefined) sanitized.eventId = input.eventId;
  if (input.release !== undefined) sanitized.release = input.release;
  if (input.correlationId !== undefined) sanitized.correlationId = input.correlationId;
  if (input.userKeyHash !== undefined) sanitized.userKeyHash = input.userKeyHash;
  return sanitized;
}

/**
 * Extracts bounded relative stack frames without URLs, query strings, hashes, or absolute paths.
 */
export function extractMobileErrorFrames(error: unknown): MobileErrorFrame[] {
  if (!(error instanceof Error) || typeof error.stack !== "string") {
    return [{ filename: "unknown.js", lineno: 1 }];
  }
  const frames: MobileErrorFrame[] = [];
  for (const line of error.stack.slice(0, 32_768).split("\n").slice(1)) {
    if (frames.length >= MAX_FRAMES) {
      break;
    }
    const frame = parseStackLine(line);
    if (frame) {
      frames.push(frame);
    }
  }
  return frames.length > 0 ? frames : [{ filename: "unknown.js", lineno: 1 }];
}

function parseStackLine(line: string): MobileErrorFrame | null {
  const match = line.match(STACK_LOCATION_PATTERN);
  if (!match) {
    return null;
  }
  const rawPath = match[1].replace(/[?#].*$/u, "");
  const segment = rawPath.split(/[\\/]/u).pop() ?? "";
  let filename: string;
  try {
    filename = decodeURIComponent(segment);
  } catch {
    return null;
  }
  if (!isValidRelativeFilename(filename)) {
    return null;
  }
  const lineno = Number.parseInt(match[2], 10);
  if (!Number.isInteger(lineno) || lineno < 1) {
    return null;
  }
  const frame: MobileErrorFrame = { filename, lineno };
  if (match[3] !== undefined) {
    const colno = Number.parseInt(match[3], 10);
    if (Number.isInteger(colno) && colno >= 0) {
      frame.colno = colno;
    }
  }
  const name = stackLineFunction(line);
  if (name !== undefined && FUNCTION_PATTERN.test(name)) {
    frame.function = name;
  }
  return frame;
}

function validateMetadata(input: MobileErrorPayload): void {
  if (!VALID_PLATFORMS.has(input.platform)) {
    throw new Error("custd: invalid mobile error platform");
  }
  if (!VALID_MODES.has(input.mode)) {
    throw new Error("custd: invalid mobile error mode");
  }
  if (typeof input.exceptionType !== "string" || !EXCEPTION_TYPE_PATTERN.test(input.exceptionType)) {
    throw new Error("custd: invalid mobile error exceptionType");
  }
  if (typeof input.environment !== "string" || !ENVIRONMENT_PATTERN.test(input.environment)) {
    throw new Error("custd: invalid mobile error environment");
  }
  validateOptionalMetadata(input);
}

function validateOptionalMetadata(input: MobileErrorPayload): void {
  if (input.eventId !== undefined && (typeof input.eventId !== "string" || !EVENT_ID_PATTERN.test(input.eventId))) {
    throw new Error("custd: invalid mobile error eventId");
  }
  if (input.release !== undefined && (typeof input.release !== "string" || !RELEASE_PATTERN.test(input.release))) {
    throw new Error("custd: invalid mobile error release");
  }
  if (
    input.correlationId !== undefined &&
    (typeof input.correlationId !== "string" || !CORRELATION_ID_PATTERN.test(input.correlationId))
  ) {
    throw new Error("custd: invalid mobile error correlationId");
  }
  if (
    input.userKeyHash !== undefined &&
    (typeof input.userKeyHash !== "string" || !USER_KEY_HASH_PATTERN.test(input.userKeyHash))
  ) {
    throw new Error("custd: invalid mobile error userKeyHash");
  }
}

function validateFrames(frames: MobileErrorFrame[]): MobileErrorFrame[] {
  if (!Array.isArray(frames) || frames.length < 1 || frames.length > MAX_FRAMES) {
    throw new Error(`custd: mobile error frames must contain 1 to ${MAX_FRAMES} items`);
  }
  return frames.map(validateFrame);
}

function validateFrame(raw: MobileErrorFrame): MobileErrorFrame {
  if (typeof raw !== "object" || raw === null) {
    throw new Error("custd: invalid mobile error frame");
  }
  if (!isValidRelativeFilename(raw.filename)) {
    throw new Error("custd: invalid mobile error frame filename");
  }
  if (!Number.isInteger(raw.lineno) || raw.lineno < 1) {
    throw new Error("custd: invalid mobile error frame lineno");
  }
  const frame: MobileErrorFrame = { filename: raw.filename, lineno: raw.lineno };
  if (raw.colno !== undefined) {
    if (!Number.isInteger(raw.colno) || raw.colno < 0) {
      throw new Error("custd: invalid mobile error frame colno");
    }
    frame.colno = raw.colno;
  }
  if (raw.function !== undefined) {
    if (typeof raw.function !== "string" || !FUNCTION_PATTERN.test(raw.function)) {
      throw new Error("custd: invalid mobile error frame function");
    }
    frame.function = raw.function;
  }
  return frame;
}

function isValidRelativeFilename(name: unknown): name is string {
  if (typeof name !== "string" || name.length === 0 || UTF8_ENCODER.encode(name).length > MAX_FILENAME_BYTES) {
    return false;
  }
  if (name.includes("://") || name.includes("?") || name.includes("#") || hasControlChar(name)) {
    return false;
  }
  if (name.startsWith("/") || name.startsWith("\\") || (name.length >= 2 && name[1] === ":")) {
    return false;
  }
  return !name
    .replace(/\\/gu, "/")
    .split("/")
    .some((segment) => segment === "..");
}

function hasControlChar(value: string): boolean {
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code < 0x20 || code === 0x7f) {
      return true;
    }
  }
  return false;
}

function parseSafeOrigin(baseUrl: string): string {
  let url: URL;
  try {
    url = new URL(baseUrl);
  } catch {
    throw new Error("custd: invalid mobile error capture baseUrl");
  }
  const isAllowedProtocol = url.protocol === "https:" || (url.protocol === "http:" && LOCAL_HOSTS.has(url.hostname));
  if (!isAllowedProtocol || url.username || url.password || url.search || url.hash || url.pathname !== "/") {
    throw new Error("custd: invalid mobile error capture baseUrl");
  }
  return url.origin;
}

async function mapMobileIntakeResponse(
  response: Response,
  fallbackEventId?: string,
): Promise<MobileErrorCaptureResult> {
  if (response.status === 202) {
    let eventId = fallbackEventId ?? "";
    try {
      const body = (await response.json()) as { eventId?: unknown };
      if (typeof body?.eventId === "string") {
        eventId = body.eventId;
      }
    } catch {
      // Keep fallbackEventId when body is empty or non-JSON.
    }
    return { status: "accepted", eventId };
  }
  if (response.status === 429) {
    return { status: "rate_limited", retryAfterSeconds: parseRetryAfterSeconds(response.headers.get("Retry-After")) };
  }
  if (response.status === 401 || response.status === 403) {
    return { status: "unauthorized" };
  }
  if (response.status === 503) {
    return { status: "disabled" };
  }
  return { status: "failed", httpStatus: response.status };
}

function parseRetryAfterSeconds(header: string | null): number {
  if (!header) {
    return 1;
  }
  const parsed = Number.parseInt(header.trim(), 10);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : 1;
}

function safeExceptionType(error: unknown): string {
  if (error instanceof Error && EXCEPTION_TYPE_PATTERN.test(error.name)) {
    return error.name;
  }
  return "Error";
}

function pruneExpiredSignatures(signatures: Map<string, number>, nowMs: number, windowMs: number): void {
  if (signatures.size < MAX_DEDUPE_SIGNATURES) {
    return;
  }
  for (const [signature, seenAt] of signatures.entries()) {
    if (nowMs - seenAt >= windowMs) {
      signatures.delete(signature);
    }
  }
}

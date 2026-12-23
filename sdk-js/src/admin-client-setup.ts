import {
  type ClientSetupApplyResponse,
  ClientSetupCalls,
  type ClientSetupManifest,
  type ClientSetupReadinessResponse,
} from "./admin-client-setup-calls.js";
import type { RequestOptions } from "./request.js";

export type ClientSetupApplyOptions = RequestOptions & {
  idempotencyKey: string;
};

export type ClientSetupApplyAndWaitOptions = ClientSetupApplyOptions & {
  timeoutMs?: number;
  intervalMs?: number;
};

export type ClientSetupApplyAndWaitResult = {
  apply: ClientSetupApplyResponse;
  readiness: ClientSetupReadinessResponse;
};

const defaultSetupReadinessTimeoutMs = 45_000;
const defaultSetupReadinessIntervalMs = 1_000;

function setupWaitDuration(value: number | undefined, fallback: number, field: string): number {
  const duration = value ?? fallback;
  if (!Number.isFinite(duration) || duration <= 0) {
    throw new Error(`custd: ${field} must be a positive finite number`);
  }
  return duration;
}

function setupApplyOptions(options: ClientSetupApplyOptions): ClientSetupApplyOptions {
  if (typeof options.idempotencyKey !== "string" || options.idempotencyKey.trim() === "") {
    throw new Error("custd: tenant manifest idempotencyKey must be non-empty");
  }
  return {
    idempotencyKey: options.idempotencyKey,
    ...(options.signal ? { signal: options.signal } : {}),
  };
}

function waitForSetupReadiness(intervalMs: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const onAbort = () => {
      if (timer !== undefined) clearTimeout(timer);
      reject(signal?.reason ?? new Error("custd: tenant manifest readiness wait aborted"));
    };
    if (signal?.aborted) {
      onAbort();
      return;
    }
    timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, intervalMs);
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

function readinessTimeoutError(tenantSlug: string, readiness: ClientSetupReadinessResponse, timeoutMs: number): Error {
  const code = readiness.safeNextActionCode || "unknown";
  return new Error(
    `custd: timed out waiting for tenant manifest readiness for "${tenantSlug}" after ${timeoutMs}ms ` +
      `(action=${readiness.safeNextAction || "unknown"}, code=${code})`,
  );
}

export class ClientSetupClient extends ClientSetupCalls {
  async applyAndWait(
    tenantSlug: string,
    manifest: ClientSetupManifest,
    options: ClientSetupApplyAndWaitOptions,
  ): Promise<ClientSetupApplyAndWaitResult> {
    const timeoutMs = setupWaitDuration(options.timeoutMs, defaultSetupReadinessTimeoutMs, "timeoutMs");
    const intervalMs = setupWaitDuration(options.intervalMs, defaultSetupReadinessIntervalMs, "intervalMs");
    const requestOptions = setupApplyOptions(options);
    const apply = await this.apply(tenantSlug, manifest, requestOptions);
    let readiness: ClientSetupReadinessResponse = apply;
    const deadline = Date.now() + timeoutMs;
    while (!readiness.ready && readiness.safeNextAction === "retry") {
      const remainingMs = deadline - Date.now();
      if (remainingMs <= 0) throw readinessTimeoutError(tenantSlug, readiness, timeoutMs);
      await waitForSetupReadiness(Math.min(intervalMs, remainingMs), options.signal);
      readiness = await this.readiness(tenantSlug, requestOptions);
    }
    if (!readiness.ready && readiness.safeNextAction === "retry") {
      throw readinessTimeoutError(tenantSlug, readiness, timeoutMs);
    }
    return { apply, readiness };
  }
}

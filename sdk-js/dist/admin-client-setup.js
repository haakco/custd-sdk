import { ClientSetupCalls, } from "./admin-client-setup-calls.js";
const defaultSetupReadinessTimeoutMs = 45000;
const defaultSetupReadinessIntervalMs = 1000;
function setupWaitDuration(value, fallback, field) {
    const duration = value ?? fallback;
    if (!Number.isFinite(duration) || duration <= 0) {
        throw new Error(`custd: ${field} must be a positive finite number`);
    }
    return duration;
}
function setupApplyOptions(options) {
    if (typeof options.idempotencyKey !== "string" || options.idempotencyKey.trim() === "") {
        throw new Error("custd: tenant manifest idempotencyKey must be non-empty");
    }
    return {
        idempotencyKey: options.idempotencyKey,
        ...(options.signal ? { signal: options.signal } : {}),
    };
}
function waitForSetupReadiness(intervalMs, signal) {
    return new Promise((resolve, reject) => {
        let timer;
        const onAbort = () => {
            if (timer !== undefined)
                clearTimeout(timer);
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
function readinessTimeoutError(tenantSlug, readiness, timeoutMs) {
    const code = readiness.safeNextActionCode || "unknown";
    return new Error(`custd: timed out waiting for tenant manifest readiness for "${tenantSlug}" after ${timeoutMs}ms ` +
        `(action=${readiness.safeNextAction || "unknown"}, code=${code})`);
}
export class ClientSetupClient extends ClientSetupCalls {
    async applyAndWait(tenantSlug, manifest, options) {
        const timeoutMs = setupWaitDuration(options.timeoutMs, defaultSetupReadinessTimeoutMs, "timeoutMs");
        const intervalMs = setupWaitDuration(options.intervalMs, defaultSetupReadinessIntervalMs, "intervalMs");
        const requestOptions = setupApplyOptions(options);
        const apply = await this.apply(tenantSlug, manifest, requestOptions);
        let readiness = apply;
        const deadline = Date.now() + timeoutMs;
        while (!readiness.ready && readiness.safeNextAction === "retry") {
            const remainingMs = deadline - Date.now();
            if (remainingMs <= 0)
                throw readinessTimeoutError(tenantSlug, readiness, timeoutMs);
            await waitForSetupReadiness(Math.min(intervalMs, remainingMs), options.signal);
            readiness = await this.readiness(tenantSlug, requestOptions);
        }
        if (!readiness.ready && readiness.safeNextAction === "retry") {
            throw readinessTimeoutError(tenantSlug, readiness, timeoutMs);
        }
        return { apply, readiness };
    }
}

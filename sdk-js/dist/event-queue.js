export class MemoryQueueStorage {
    constructor() {
        this.events = [];
    }
    load() {
        return [...this.events];
    }
    save(events) {
        this.events = [...events];
    }
    clear() {
        this.events = [];
    }
}
export class LocalStorageQueueStorage {
    constructor(key = "custd_event_queue") {
        this.key = key;
    }
    load() {
        if (typeof localStorage === "undefined") {
            return [];
        }
        const raw = localStorage.getItem(this.key);
        if (!raw) {
            return [];
        }
        try {
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed)) {
                return parsed;
            }
        }
        catch {
            return [];
        }
        return [];
    }
    save(events) {
        if (typeof localStorage === "undefined") {
            return;
        }
        localStorage.setItem(this.key, JSON.stringify(events));
    }
    clear() {
        if (typeof localStorage === "undefined") {
            return;
        }
        localStorage.removeItem(this.key);
    }
}
export class RetryableError extends Error {
}
export function normalizeRetryOptions(options) {
    return {
        maxAttempts: options?.maxAttempts ?? 3,
        baseDelayMs: options?.baseDelayMs ?? 200,
        maxDelayMs: options?.maxDelayMs ?? 2000,
        jitter: options?.jitter ?? 0.2,
        retryOnStatuses: options?.retryOnStatuses ?? [408, 429, 500, 502, 503, 504],
    };
}
export async function withRetry(options, op) {
    let attempt = 0;
    for (;;) {
        attempt++;
        try {
            return await op();
        }
        catch (err) {
            const retryable = err instanceof RetryableError || err instanceof TypeError;
            if (!retryable || attempt >= options.maxAttempts) {
                throw err;
            }
            const delay = backoffDelay(options, attempt);
            await sleep(delay);
        }
    }
}
function backoffDelay(options, attempt) {
    const exp = options.baseDelayMs * 2 ** (attempt - 1);
    const capped = Math.min(exp, options.maxDelayMs);
    const jitter = capped * options.jitter * (Math.random() * 2 - 1);
    return Math.max(0, capped + jitter);
}
function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

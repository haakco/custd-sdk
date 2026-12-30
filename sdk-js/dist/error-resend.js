// Sends an error report again after no answer, 429 or 5xx. The event ID stays the same, so Custd knows a report that it
// already has. contract-fixtures/error-resend.json holds the rule for every SDK.
const waitsMs = [2000, 10000, 30000];
const jitter = 0.2;
const maxRetryAfterMs = 60000;
const maxWaiting = 10;
/** Longer than all tries together. It frees the place of a report whose Worker was stopped. */
const maxAgeMs = 240000;
/** How long to wait before the next try, or undefined to give up. `random` is from 0 to 1. */
export function errorResendWaitMs(resends, { status, retryAfter }, random) {
    const isTemporary = status === undefined || status === 429 || status >= 500;
    const serverWaitMs = retryAfterMs(retryAfter);
    if (!isTemporary || resends >= waitsMs.length || serverWaitMs > maxRetryAfterMs)
        return undefined;
    return Math.max(waitsMs[resends], serverWaitMs) * (1 + jitter * random);
}
function retryAfterMs(header) {
    const text = header?.trim() ?? "";
    return /^\d+$/u.test(text) ? Number(text) * 1000 : 0;
}
/** Holds the reports that wait for another try, in memory only. */
export class ErrorResender {
    constructor() {
        this.waiting = new Set();
        this.onPageHide = () => {
            const now = Date.now();
            for (const entry of this.waiting)
                if (entry.notBefore <= now)
                    entry.wake?.(true);
        };
    }
    /**
     * Takes over a report after its first try, and returns at once. False means that it is not sent again. `send` never
     * rejects, and `isClosing` asks for a request that outlives the page.
     */
    offer(first, send, { waitUntil } = {}) {
        const now = Date.now();
        for (const entry of this.waiting)
            if (entry.expiresAt <= now)
                this.remove(entry);
        const waitMs = errorResendWaitMs(0, first, Math.random());
        if (waitMs === undefined || this.waiting.size >= maxWaiting || (isWorker() && !waitUntil))
            return false;
        const entry = { expiresAt: now + maxAgeMs, notBefore: 0 };
        if (this.waiting.size === 0 && isPage())
            window.addEventListener("pagehide", this.onPageHide);
        this.waiting.add(entry);
        const work = this.run(entry, first, waitMs, send);
        waitUntil?.(work);
        return true;
    }
    async run(entry, first, firstWaitMs, send) {
        let answer = first;
        let waitMs = firstWaitMs;
        for (let resends = 1; waitMs !== undefined; resends += 1) {
            entry.notBefore = Date.now() + retryAfterMs(answer.retryAfter);
            const isClosing = await pause(entry, waitMs);
            answer = await send(isClosing);
            waitMs = isClosing ? undefined : errorResendWaitMs(resends, answer, Math.random());
        }
        this.remove(entry);
    }
    remove(entry) {
        this.waiting.delete(entry);
        if (this.waiting.size === 0 && isPage())
            window.removeEventListener("pagehide", this.onPageHide);
    }
}
/** One for all clients, so that many clients do not hold more reports than one does. */
export const errorResender = new ErrorResender();
function pause(entry, waitMs) {
    return new Promise((resolve) => {
        const wake = (isClosing) => {
            clearTimeout(timer);
            entry.wake = undefined;
            resolve(isClosing);
        };
        const timer = setTimeout(() => wake(false), waitMs);
        // A waiting report does not keep a Node process alive.
        timer.unref?.();
        entry.wake = wake;
    });
}
const isWorker = () => globalThis.navigator?.userAgent === "Cloudflare-Workers";
const isPage = () => typeof document !== "undefined" && typeof window !== "undefined";

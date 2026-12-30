// Sends an error report again after no answer, 429 or 5xx. The event ID stays the same, so Custd knows a report that it
// already has. contract-fixtures/error-resend.json holds the rule for every SDK.

/** Of a try. No status means that no answer came. */
export type ErrorSendAnswer = { status?: number; retryAfter?: string | null };

export type ErrorResendOptions = {
  /**
   * Pass `(work) => ctx.waitUntil(work)` in a Cloudflare Worker. A Worker stops work that it does not know of, so
   * without this a report is not sent again there.
   */
  waitUntil?: (work: Promise<unknown>) => void;
};

const waitsMs = [2_000, 10_000, 30_000];
const jitter = 0.2;
const maxRetryAfterMs = 60_000;
const maxWaiting = 10;
/** Longer than all tries together. It frees the place of a report whose Worker was stopped. */
const maxAgeMs = 240_000;

/** How long to wait before the next try, or undefined to give up. `random` is from 0 to 1. */
export function errorResendWaitMs(
  resends: number,
  { status, retryAfter }: ErrorSendAnswer,
  random: number,
): number | undefined {
  const isTemporary = status === undefined || status === 429 || status >= 500;
  const serverWaitMs = retryAfterMs(retryAfter);
  if (!isTemporary || resends >= waitsMs.length || serverWaitMs > maxRetryAfterMs) return undefined;
  return Math.max(waitsMs[resends], serverWaitMs) * (1 + jitter * random);
}

function retryAfterMs(header: string | null | undefined): number {
  const text = header?.trim() ?? "";
  return /^\d+$/u.test(text) ? Number(text) * 1_000 : 0;
}

type Waiting = {
  expiresAt: number;
  /** The server asked for no request before this time. */
  notBefore: number;
  /** Ends the wait. True when the page closes, so this is the last try. */
  wake?: (isClosing: boolean) => void;
};

/** Holds the reports that wait for another try, in memory only. */
export class ErrorResender {
  private readonly waiting = new Set<Waiting>();

  /**
   * Takes over a report after its first try, and returns at once. False means that it is not sent again. `send` never
   * rejects, and `isClosing` asks for a request that outlives the page.
   */
  offer(
    first: ErrorSendAnswer,
    send: (isClosing: boolean) => Promise<ErrorSendAnswer>,
    { waitUntil }: ErrorResendOptions = {},
  ): boolean {
    const now = Date.now();
    for (const entry of this.waiting) if (entry.expiresAt <= now) this.remove(entry);
    const waitMs = errorResendWaitMs(0, first, Math.random());
    if (waitMs === undefined || this.waiting.size >= maxWaiting || (isWorker() && !waitUntil)) return false;
    const entry: Waiting = { expiresAt: now + maxAgeMs, notBefore: 0 };
    if (this.waiting.size === 0 && isPage()) window.addEventListener("pagehide", this.onPageHide);
    this.waiting.add(entry);
    const work = this.run(entry, first, waitMs, send);
    waitUntil?.(work);
    return true;
  }

  private async run(
    entry: Waiting,
    first: ErrorSendAnswer,
    firstWaitMs: number,
    send: (isClosing: boolean) => Promise<ErrorSendAnswer>,
  ): Promise<void> {
    let answer = first;
    let waitMs: number | undefined = firstWaitMs;
    for (let resends = 1; waitMs !== undefined; resends += 1) {
      entry.notBefore = Date.now() + retryAfterMs(answer.retryAfter);
      const isClosing = await pause(entry, waitMs);
      answer = await send(isClosing);
      waitMs = isClosing ? undefined : errorResendWaitMs(resends, answer, Math.random());
    }
    this.remove(entry);
  }

  private remove(entry: Waiting): void {
    this.waiting.delete(entry);
    if (this.waiting.size === 0 && isPage()) window.removeEventListener("pagehide", this.onPageHide);
  }

  private readonly onPageHide = (): void => {
    const now = Date.now();
    for (const entry of this.waiting) if (entry.notBefore <= now) entry.wake?.(true);
  };
}

/** One for all clients, so that many clients do not hold more reports than one does. */
export const errorResender = new ErrorResender();

function pause(entry: Waiting, waitMs: number): Promise<boolean> {
  return new Promise((resolve) => {
    const wake = (isClosing: boolean): void => {
      clearTimeout(timer);
      entry.wake = undefined;
      resolve(isClosing);
    };
    const timer = setTimeout(() => wake(false), waitMs);
    // A waiting report does not keep a Node process alive.
    (timer as unknown as { unref?: () => void }).unref?.();
    entry.wake = wake;
  });
}

const isWorker = (): boolean => globalThis.navigator?.userAgent === "Cloudflare-Workers";
const isPage = (): boolean => typeof document !== "undefined" && typeof window !== "undefined";

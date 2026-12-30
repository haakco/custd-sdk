import type { EventEnvelope } from "./event-envelope.js";

export type RetryOptions = {
  maxAttempts?: number;
  baseDelayMs?: number;
  maxDelayMs?: number;
  jitter?: number;
  retryOnStatuses?: number[];
};

export type QueueStorage = {
  load: () => EventEnvelope[];
  save: (events: EventEnvelope[]) => void;
  clear: () => void;
};

export class MemoryQueueStorage implements QueueStorage {
  private events: EventEnvelope[] = [];

  load(): EventEnvelope[] {
    return [...this.events];
  }

  save(events: EventEnvelope[]): void {
    this.events = [...events];
  }

  clear(): void {
    this.events = [];
  }
}

export class LocalStorageQueueStorage implements QueueStorage {
  private key: string;

  constructor(key = "custd_event_queue") {
    this.key = key;
  }

  load(): EventEnvelope[] {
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
        return parsed as EventEnvelope[];
      }
    } catch {
      return [];
    }
    return [];
  }

  save(events: EventEnvelope[]): void {
    if (typeof localStorage === "undefined") {
      return;
    }
    localStorage.setItem(this.key, JSON.stringify(events));
  }

  clear(): void {
    if (typeof localStorage === "undefined") {
      return;
    }
    localStorage.removeItem(this.key);
  }
}

export class RetryableError extends Error {}

export function normalizeRetryOptions(options?: RetryOptions): Required<RetryOptions> {
  return {
    maxAttempts: options?.maxAttempts ?? 3,
    baseDelayMs: options?.baseDelayMs ?? 200,
    maxDelayMs: options?.maxDelayMs ?? 2000,
    jitter: options?.jitter ?? 0.2,
    retryOnStatuses: options?.retryOnStatuses ?? [408, 429, 500, 502, 503, 504],
  };
}

export async function withRetry<T>(options: Required<RetryOptions>, op: () => Promise<T>): Promise<T> {
  let attempt = 0;
  for (;;) {
    attempt++;
    try {
      return await op();
    } catch (err) {
      const retryable = err instanceof RetryableError || err instanceof TypeError;
      if (!retryable || attempt >= options.maxAttempts) {
        throw err;
      }
      const delay = backoffDelay(options, attempt);
      await sleep(delay);
    }
  }
}

function backoffDelay(options: Required<RetryOptions>, attempt: number): number {
  const exp = options.baseDelayMs * 2 ** (attempt - 1);
  const capped = Math.min(exp, options.maxDelayMs);
  const jitter = capped * options.jitter * (Math.random() * 2 - 1);
  return Math.max(0, capped + jitter);
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

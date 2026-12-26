import type { AppRealtimeGrant } from "./admin-app-realtime.js";

// Pushed change notifications for app realtime channels.
// One WebSocket per client carries every watched channel:
// - Connections authenticate with a short-lived channel grant (`{ type: "hello", mode: "app", grant }`).
// - Channel watches subscribe with a short-lived listen-only grant, renew it automatically at ~80% of
//   its lifetime, and recover from `grant_expired` without app code handling expiry.
// - While the socket is down or refused, pollers fall back to their timers; the socket reconnects with
//   full-jittered exponential backoff and resubscribes everything.

/** The part of the browser WebSocket this channel uses. */
export type AppWebSocket = {
  readonly readyState: number;
  onopen: ((event: unknown) => void) | null;
  onmessage: ((event: { data: unknown }) => void) | null;
  onclose: ((event: { code: number }) => void) | null;
  onerror: ((event: unknown) => void) | null;
  send(data: string): void;
  close(code?: number, reason?: string): void;
};

/** Builds a socket for a URL; `globalThis.WebSocket` is the default. */
export type AppWebSocketFactory = (url: string) => AppWebSocket;

/** What one watched app realtime channel supplies to subscribe and renew its grant. */
export type AppChannelPushTarget = {
  channel: string;
  getGrant: () => Promise<AppRealtimeGrant>;
};

/** What the push socket tells a watched channel. */
export type AppChannelPushEvents = {
  /** The channel changed or the subscription (re)started. */
  changed: (event: { reason: "subscribed" | "pushed"; revision?: number }) => void;
  /** Push is carrying this channel (true) or not (false); while false the watcher polls on its timer. */
  pushed: (on: boolean) => void;
};

export const APP_REALTIME_PATH = "/api/v1/realtime";

const OPEN = 1;
const MIN_RETRY_MS = 1000;
const MAX_RETRY_MS = 30_000;
/** Renew grants at 80% of their remaining lifetime so live subscriptions never hit expiry. */
const GRANT_RENEW_FRACTION = 0.8;
/** Minimum remaining lifetime required before reusing a cached grant on reconnect. */
const GRANT_REUSE_MARGIN_MS = 1000;
/** The server refused the hello or the frame (e.g. expired or revoked grant). */
const CLOSE_REFUSED = 1008;
/** Bounded retries after a 1008 close (with fresh grant fetch) before permanently giving up. */
const MAX_REFUSED_RETRIES = 3;

type ChannelEntry = {
  name: string;
  target: AppChannelPushTarget;
  events: AppChannelPushEvents;
  grant?: AppRealtimeGrant;
  grantInFlight?: Promise<AppRealtimeGrant | undefined>;
  renewTimer?: ReturnType<typeof setTimeout>;
  grantRetryTimer?: ReturnType<typeof setTimeout>;
  grantRetries: number;
  active: boolean;
};

export class AppPushChannel {
  private readonly entries = new Map<string, ChannelEntry>();
  private socket: AppWebSocket | undefined;
  private helloEntry: ChannelEntry | undefined;
  private ready = false;
  private refused = false;
  private refusedRetries = 0;
  private forceFreshHello = false;
  private lastSeedName: string | undefined;
  private retries = 0;
  private retryTimer: ReturnType<typeof setTimeout> | undefined;
  private connectingGrant = false;
  private nextName = 0;

  constructor(
    private readonly url: string,
    private readonly createSocket: AppWebSocketFactory,
    private readonly random: () => number = Math.random,
  ) {}

  /**
   * Starts pushing changes for one app realtime channel using a short-lived grant; the returned
   * function stops it and closes the socket when no watches remain.
   */
  watchChannel(target: AppChannelPushTarget, events: AppChannelPushEvents): () => void {
    this.nextName += 1;
    const entry: ChannelEntry = {
      name: `c${this.nextName}`,
      target,
      events,
      grantRetries: 0,
      active: true,
    };
    this.entries.set(entry.name, entry);
    if (this.refused) {
      this.refused = false;
      this.refusedRetries = 0;
      this.retries = 0;
    }
    if (this.ready) void this.subscribeChannel(entry);
    else this.connect();
    return () => this.unwatch(entry);
  }

  private unwatch(entry: ChannelEntry): void {
    if (!this.entries.delete(entry.name)) return;
    entry.active = false;
    this.clearChannelTimers(entry);
    if (this.ready) this.sendFrame({ type: "unsubscribe", subscription: entry.name });
    if (this.entries.size === 0) this.disconnect();
  }

  private connect(): void {
    if (this.socket || this.retryTimer || this.refused || this.entries.size === 0 || this.connectingGrant) return;
    this.connectingGrant = true;
    void this.acquireHelloGrant().then((picked) => {
      this.connectingGrant = false;
      if (this.entries.size === 0 || this.socket || this.refused) return;
      if (!picked) {
        for (const entry of this.entries.values()) entry.events.pushed(false);
        this.scheduleReconnect();
        return;
      }
      if (!picked.entry.active) {
        this.connect();
        return;
      }
      this.helloEntry = picked.entry;
      this.openSocket({ type: "hello", mode: "app", grant: picked.grant.token });
    });
  }

  private async acquireHelloGrant(): Promise<{ entry: ChannelEntry; grant: AppRealtimeGrant } | undefined> {
    const forceFresh = this.forceFreshHello;
    const tried = new Set<string>();
    while (!this.refused && !this.socket && this.entries.size > 0) {
      const candidate = this.orderedEntries().find((entry) => entry.active && !tried.has(entry.name));
      if (!candidate) return undefined;
      tried.add(candidate.name);
      this.lastSeedName = candidate.name;
      const grant = await this.ensureGrant(candidate, forceFresh);
      if (this.refused || this.socket || this.entries.size === 0) return undefined;
      if (grant && candidate.active) {
        return { entry: candidate, grant };
      }
    }
    return undefined;
  }

  private openSocket(helloFrame: Record<string, unknown>): void {
    let socket: AppWebSocket;
    try {
      socket = this.createSocket(this.url);
    } catch {
      this.refused = true;
      for (const entry of this.entries.values()) entry.events.pushed(false);
      return;
    }
    this.socket = socket;
    socket.onopen = () => this.sendFrame(helloFrame);
    socket.onmessage = (event) => this.receive(event.data);
    socket.onclose = (event) => this.closed(socket, event.code);
    socket.onerror = () => undefined;
  }

  private disconnect(): void {
    this.clearRetry();
    this.connectingGrant = false;
    const socket = this.socket;
    this.socket = undefined;
    this.helloEntry = undefined;
    this.ready = false;
    this.refused = false;
    this.refusedRetries = 0;
    this.forceFreshHello = false;
    this.retries = 0;
    socket?.close(1000, "no watched channels");
  }

  private receive(data: unknown): void {
    const frame = parseFrame(data);
    if (!frame) return;
    if (frame.type === "ready") {
      this.ready = true;
      this.retries = 0;
      this.refusedRetries = 0;
      this.forceFreshHello = false;
      for (const entry of this.entries.values()) {
        void this.subscribeChannel(entry);
      }
      return;
    }
    const entry = typeof frame.subscription === "string" ? this.entries.get(frame.subscription) : undefined;
    if (!entry) return;
    this.receiveChannelFrame(entry, frame);
  }

  private receiveChannelFrame(entry: ChannelEntry, frame: ServerFrame): void {
    const revision = typeof frame.revision === "number" ? frame.revision : undefined;
    if (frame.type === "subscribed") {
      entry.grantRetries = 0;
      entry.events.pushed(true);
      entry.events.changed({ reason: "subscribed", revision });
      this.scheduleRenew(entry);
    } else if (frame.type === "channel.changed") {
      entry.events.changed({ reason: "pushed", revision });
    } else if (frame.type === "refused") {
      this.clearRenewTimer(entry);
      entry.grant = undefined;
      if (frame.code === "grant_expired") {
        // The grant ran out without a renew: fetch a fresh grant and subscribe again.
        entry.events.pushed(false);
        void this.subscribeChannel(entry, true);
      } else {
        entry.events.pushed(false);
        this.scheduleGrantRetry(entry);
      }
    }
  }

  private async subscribeChannel(entry: ChannelEntry, forceFresh = false): Promise<void> {
    this.clearGrantRetryTimer(entry);
    const grant = await this.ensureGrant(entry, forceFresh);
    if (!entry.active || !this.ready) return;
    if (!grant) {
      entry.events.pushed(false);
      this.scheduleGrantRetry(entry);
      return;
    }
    this.sendFrame({
      type: "subscribe",
      subscription: entry.name,
      channel: entry.target.channel,
      grant: grant.token,
    });
  }

  private async renewChannel(entry: ChannelEntry): Promise<void> {
    if (!entry.active || !this.ready) return;
    const grant = await this.ensureGrant(entry, true);
    if (!entry.active || !this.ready) return;
    if (!grant) {
      // Keep polling/retrying grant fetch before expiry; if it expires, `grant_expired` also recovers.
      this.scheduleRenewRetry(entry);
      return;
    }
    entry.grantRetries = 0;
    this.sendFrame({
      type: "renew",
      grant: grant.token,
    });
    this.scheduleRenew(entry);
  }

  private ensureGrant(entry: ChannelEntry, forceFresh: boolean): Promise<AppRealtimeGrant | undefined> {
    if (!forceFresh && entry.grant && grantRemainingMs(entry.grant) > GRANT_REUSE_MARGIN_MS) {
      return Promise.resolve(entry.grant);
    }
    if (entry.grantInFlight) return entry.grantInFlight;
    const promise = entry.target
      .getGrant()
      .then((grant) => {
        if (entry.active) entry.grant = grant;
        return grant;
      })
      .catch(() => undefined)
      .finally(() => {
        if (entry.grantInFlight === promise) entry.grantInFlight = undefined;
      });
    entry.grantInFlight = promise;
    return promise;
  }

  private scheduleRenew(entry: ChannelEntry): void {
    this.clearRenewTimer(entry);
    if (!entry.active || !entry.grant) return;
    const remaining = grantRemainingMs(entry.grant);
    const delay = remaining <= 0 ? 0 : Math.floor(remaining * GRANT_RENEW_FRACTION);
    entry.renewTimer = setTimeout(() => {
      entry.renewTimer = undefined;
      void this.renewChannel(entry);
    }, delay);
  }

  private scheduleRenewRetry(entry: ChannelEntry): void {
    this.clearRenewTimer(entry);
    if (!entry.active || !this.ready) return;
    const delay = this.jitteredDelay(entry.grantRetries);
    entry.grantRetries += 1;
    entry.renewTimer = setTimeout(() => {
      entry.renewTimer = undefined;
      void this.renewChannel(entry);
    }, delay);
  }

  private scheduleGrantRetry(entry: ChannelEntry): void {
    this.clearGrantRetryTimer(entry);
    if (!entry.active || !this.ready) return;
    const delay = this.jitteredDelay(entry.grantRetries);
    entry.grantRetries += 1;
    entry.grantRetryTimer = setTimeout(() => {
      entry.grantRetryTimer = undefined;
      if (entry.active && this.ready) void this.subscribeChannel(entry, true);
    }, delay);
  }

  private closed(socket: AppWebSocket, code: number): void {
    if (this.socket !== socket) return;
    const helloEntry = this.helloEntry;
    this.socket = undefined;
    this.helloEntry = undefined;
    this.ready = false;
    for (const entry of this.entries.values()) {
      this.clearChannelTimers(entry);
      entry.events.pushed(false);
    }
    if (code === CLOSE_REFUSED) {
      if (helloEntry) helloEntry.grant = undefined;
      for (const entry of this.entries.values()) {
        entry.grant = undefined;
      }
      this.forceFreshHello = true;
      this.refusedRetries += 1;
      if (this.refusedRetries > MAX_REFUSED_RETRIES) {
        this.refused = true;
        return;
      }
    }
    this.scheduleReconnect();
  }

  private scheduleReconnect(): void {
    if (this.entries.size === 0 || this.retryTimer) return;
    const delay = this.jitteredDelay(this.retries);
    this.retries += 1;
    this.retryTimer = setTimeout(() => {
      this.retryTimer = undefined;
      this.connect();
    }, delay);
  }

  private jitteredDelay(attempt: number): number {
    // Full jitter, between 0 and the capped exponential delay, so clients dropped together do
    // not return together.
    return Math.floor(this.random() * Math.min(MIN_RETRY_MS * 2 ** attempt, MAX_RETRY_MS));
  }

  private clearRetry(): void {
    if (this.retryTimer !== undefined) clearTimeout(this.retryTimer);
    this.retryTimer = undefined;
  }

  private clearRenewTimer(entry: ChannelEntry): void {
    if (entry.renewTimer !== undefined) clearTimeout(entry.renewTimer);
    entry.renewTimer = undefined;
  }

  private clearGrantRetryTimer(entry: ChannelEntry): void {
    if (entry.grantRetryTimer !== undefined) clearTimeout(entry.grantRetryTimer);
    entry.grantRetryTimer = undefined;
  }

  private clearChannelTimers(entry: ChannelEntry): void {
    this.clearRenewTimer(entry);
    this.clearGrantRetryTimer(entry);
  }

  private orderedEntries(): ChannelEntry[] {
    const list = [...this.entries.values()];
    if (list.length <= 1 || this.lastSeedName === undefined) return list;
    const idx = list.findIndex((entry) => entry.name === this.lastSeedName);
    if (idx === -1) return list;
    const start = (idx + 1) % list.length;
    return [...list.slice(start), ...list.slice(0, start)];
  }

  private sendFrame(frame: Record<string, unknown>): void {
    if (this.socket?.readyState === OPEN) this.socket.send(JSON.stringify(frame));
  }
}

/** The realtime URL for an API origin: the same host, over ws(s). */
export function appRealtimeUrl(apiBaseUrl: string): string {
  const url = new URL(`${apiBaseUrl.replace(/\/+$/, "")}${APP_REALTIME_PATH}`);
  url.protocol = url.protocol === "http:" ? "ws:" : "wss:";
  return url.toString();
}

/** The global WebSocket as a factory, or undefined where there is none. */
export function globalWebSocketFactory(): AppWebSocketFactory | undefined {
  const WebSocketClass = (globalThis as { WebSocket?: new (url: string) => AppWebSocket }).WebSocket;
  return WebSocketClass ? (url) => new WebSocketClass(url) : undefined;
}

type ServerFrame = { type?: unknown; subscription?: unknown; code?: unknown; revision?: unknown; channel?: unknown };

function parseFrame(data: unknown): ServerFrame | undefined {
  if (typeof data !== "string") return undefined;
  try {
    const frame: unknown = JSON.parse(data);
    return typeof frame === "object" && frame !== null ? (frame as ServerFrame) : undefined;
  } catch {
    return undefined;
  }
}

function grantRemainingMs(grant: AppRealtimeGrant): number {
  const expiresAtMs = Date.parse(grant.expiresAt);
  if (Number.isNaN(expiresAtMs)) return 0;
  return expiresAtMs - Date.now();
}

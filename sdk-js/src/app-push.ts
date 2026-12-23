import type { AppRealtimeGrant } from "./admin-app-realtime.js";

// Pushed change notifications for watched app reads and app realtime channels.
// One WebSocket per client carries every watched item and channel:
// - Browsers with a Site key say hello with `siteKey`; grant-only clients say hello with a `grant`.
// - Item reads subscribe with their link or user token and poll conditionally on `subscribed` / `item.changed`.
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

/** What one watched item read sends when it subscribes. Tokens are read at every (re)subscribe. */
export type AppPushTarget = {
  linkToken?: string;
  item?: string;
  userToken: () => string | undefined;
};

/** What the channel tells a watched item read. */
export type AppPushEvents = {
  /** The item changed, or the subscription (re)started: poll now. */
  changed: () => void;
  /** Push is carrying this read (true) or not (false); while false the read polls on its timer. */
  pushed: (on: boolean) => void;
};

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
/** The server refused the hello or the frame: retrying cannot help until the page reloads. */
const CLOSE_REFUSED = 1008;

type ItemEntry = {
  kind: "item";
  name: string;
  target: AppPushTarget;
  events: AppPushEvents;
  sentUserToken?: string;
};

type ChannelEntry = {
  kind: "channel";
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

type Entry = ItemEntry | ChannelEntry;

export class AppPushChannel {
  private readonly entries = new Map<string, Entry>();
  private socket: AppWebSocket | undefined;
  private ready = false;
  private refused = false;
  private retries = 0;
  private retryTimer: ReturnType<typeof setTimeout> | undefined;
  private connectingGrant = false;
  private nextName = 0;

  constructor(
    private readonly url: string,
    private readonly siteKey: string | undefined,
    private readonly createSocket: AppWebSocketFactory,
    private readonly random: () => number = Math.random,
  ) {}

  /** Starts pushing changes for one watched item read; the returned function stops it. */
  watch(target: AppPushTarget, events: AppPushEvents): () => void {
    this.nextName += 1;
    const entry: ItemEntry = { kind: "item", name: `w${this.nextName}`, target, events };
    this.entries.set(entry.name, entry);
    if (this.ready) this.subscribeItem(entry);
    else this.connect();
    return () => this.unwatch(entry);
  }

  /**
   * Starts pushing changes for one app realtime channel using a short-lived grant; the returned
   * function stops it and closes the socket when no watches remain.
   */
  watchChannel(target: AppChannelPushTarget, events: AppChannelPushEvents): () => void {
    this.nextName += 1;
    const entry: ChannelEntry = {
      kind: "channel",
      name: `c${this.nextName}`,
      target,
      events,
      grantRetries: 0,
      active: true,
    };
    this.entries.set(entry.name, entry);
    if (this.ready) void this.subscribeChannel(entry);
    else this.connect();
    return () => this.unwatch(entry);
  }

  /**
   * Resubscribes every item read whose signed-in user's token changed since it subscribed, so a
   * sign-in, refresh or sign-out does not leave the server checking a token the page dropped.
   */
  refreshCredentials(): void {
    if (!this.ready) return;
    for (const entry of this.entries.values()) {
      if (entry.kind !== "item") continue;
      if (entry.target.userToken() === entry.sentUserToken) continue;
      this.sendFrame({ type: "unsubscribe", subscription: entry.name });
      this.subscribeItem(entry);
    }
  }

  private unwatch(entry: Entry): void {
    if (!this.entries.delete(entry.name)) return;
    if (entry.kind === "channel") {
      entry.active = false;
      this.clearChannelTimers(entry);
    }
    if (this.ready) this.sendFrame({ type: "unsubscribe", subscription: entry.name });
    if (this.entries.size === 0) this.disconnect();
  }

  private connect(): void {
    if (this.socket || this.retryTimer || this.refused || this.entries.size === 0) return;
    if (this.siteKey) {
      this.openSocket({ type: "hello", mode: "app", siteKey: this.siteKey });
      return;
    }
    if (this.connectingGrant) return;
    const seed = this.firstChannelEntry();
    if (!seed) return;
    this.connectingGrant = true;
    void this.ensureGrant(seed, false).then((grant) => {
      this.connectingGrant = false;
      if (this.entries.size === 0 || this.socket || this.refused) return;
      if (!grant) {
        seed.events.pushed(false);
        this.scheduleReconnect();
        return;
      }
      this.openSocket({ type: "hello", mode: "app", grant: grant.token });
    });
  }

  private openSocket(helloFrame: Record<string, unknown>): void {
    let socket: AppWebSocket;
    try {
      socket = this.createSocket(this.url);
    } catch {
      this.refused = true;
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
    this.ready = false;
    this.retries = 0;
    socket?.close(1000, "no watched reads");
  }

  private receive(data: unknown): void {
    const frame = parseFrame(data);
    if (!frame) return;
    if (frame.type === "ready") {
      this.ready = true;
      this.retries = 0;
      for (const entry of this.entries.values()) {
        if (entry.kind === "item") this.subscribeItem(entry);
        else void this.subscribeChannel(entry);
      }
      return;
    }
    const entry = typeof frame.subscription === "string" ? this.entries.get(frame.subscription) : undefined;
    if (!entry) return;
    if (entry.kind === "item") {
      this.receiveItemFrame(entry, frame);
    } else {
      this.receiveChannelFrame(entry, frame);
    }
  }

  private receiveItemFrame(entry: ItemEntry, frame: ServerFrame): void {
    if (frame.type === "subscribed") {
      entry.events.pushed(true);
      entry.events.changed();
    } else if (frame.type === "item.changed") {
      entry.events.changed();
    } else if (frame.type === "refused") {
      // A user token that rotated since it subscribed is tried once more with the new one;
      // otherwise the read's own poll reports why, and it keeps polling on its timer.
      if (entry.target.userToken() !== entry.sentUserToken) this.subscribeItem(entry);
      else entry.events.pushed(false);
    }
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

  private subscribeItem(entry: ItemEntry): void {
    entry.sentUserToken = entry.target.userToken();
    this.sendFrame({
      type: "subscribe",
      subscription: entry.name,
      linkToken: entry.target.linkToken,
      userToken: entry.sentUserToken,
      item: entry.target.item,
    });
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
      subscription: entry.name,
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
    this.socket = undefined;
    this.ready = false;
    for (const entry of this.entries.values()) {
      if (entry.kind === "channel") this.clearChannelTimers(entry);
      entry.events.pushed(false);
    }
    if (code === CLOSE_REFUSED) {
      this.refused = true;
      return;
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

  private firstChannelEntry(): ChannelEntry | undefined {
    for (const entry of this.entries.values()) {
      if (entry.kind === "channel") return entry;
    }
    return undefined;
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

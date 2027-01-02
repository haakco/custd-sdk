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
/** The server is temporarily unavailable or hit a connection/hello timeout limit. */
const CLOSE_TRY_AGAIN_LATER = 1013;
/** The grant expired or the connection reached its maximum lifetime; fetch fresh grants and reconnect. */
const CLOSE_EXPIRED = 4001;
/** Quick retries after a 1008 close (each with a fresh grant) before retrying slowly. */
const MAX_REFUSED_RETRIES = 3;
/** The wait between tries once the quick retries are used up: a random time in this range. */
const MIN_REFUSED_RETRY_MS = 2 * 60_000;
const MAX_REFUSED_RETRY_MS = 5 * 60_000;
/** How long a subscribed connection must stay open before its earlier failures are forgotten. */
const STABLE_CONNECTION_MS = 10_000;
/** How long a grant request, or a new connection until the server's `ready`, may take. */
const ANSWER_TIMEOUT_MS = 15_000;
/** Rolling window matching realtime-api's default subscribe/renew attempt budget (2 * 32 per minute). */
const SUBSCRIBE_WINDOW_MS = 60_000;
const DEFAULT_MAX_SUBSCRIBES_PER_MINUTE = 64;

type ChannelEntry = {
  name: string;
  target: AppChannelPushTarget;
  events: AppChannelPushEvents;
  grant?: AppRealtimeGrant;
  grantInFlight?: Promise<AppRealtimeGrant | undefined>;
  renewTimer?: ReturnType<typeof setTimeout>;
  grantRetryTimer?: ReturnType<typeof setTimeout>;
  grantRetries: number;
  /** Holds one of the subscriptions the server allows on this connection. */
  hasPlace: boolean;
  /** The server had no place for this channel; do not ask again before this time. */
  limitedUntil: number;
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
  private stableTimer: ReturnType<typeof setTimeout> | undefined;
  private readyTimer: ReturnType<typeof setTimeout> | undefined;
  private heartbeatMs = 0;
  private idleTimer: ReturnType<typeof setTimeout> | undefined;
  private pongTimer: ReturnType<typeof setTimeout> | undefined;
  private listeningNetwork = false;
  private maxSubscriptions = Number.POSITIVE_INFINITY;
  private attemptTimestamps: number[] = [];
  private rateLimitedUntil = 0;
  private rateLimitRetries = 0;
  private paceTimer: ReturnType<typeof setTimeout> | undefined;
  private paceFireAt = 0;
  private connectingGrant = false;
  private nextName = 0;
  private readonly onOffline = (): void => {
    for (const entry of this.entries.values()) entry.events.pushed(false);
    const socket = this.socket;
    if (socket) {
      this.closed(socket, CLOSE_TRY_AGAIN_LATER);
      socket.close();
    }
  };
  private readonly onOnline = (): void => {
    if (this.entries.size === 0 || this.socket || this.ready) return;
    this.clearRetry();
    this.retries = 0;
    this.connect();
  };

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
      hasPlace: false,
      limitedUntil: 0,
      active: true,
    };
    // Only limited channels were left, so the reconnect was waiting for them.
    if (this.limitedForMs() > 0) this.clearRetry();
    this.entries.set(entry.name, entry);
    if (this.refused) {
      this.refused = false;
      this.refusedRetries = 0;
      this.retries = 0;
    }
    if (this.refusedRetries > MAX_REFUSED_RETRIES) {
      // The new channel's grant may be accepted, so try it now. Another refusal waits minutes again.
      this.refusedRetries = MAX_REFUSED_RETRIES;
      this.clearRetry();
    }
    if (this.ready) this.fillPlaces();
    else this.connect();
    this.ensureNetworkListeners();
    return () => this.unwatch(entry);
  }

  private unwatch(entry: ChannelEntry): void {
    if (!this.entries.delete(entry.name)) return;
    entry.active = false;
    this.clearChannelTimers(entry);
    if (this.ready) this.sendFrame({ type: "unsubscribe", subscription: entry.name });
    if (this.entries.size === 0) this.disconnect();
    else if (this.ready) this.fillPlaces();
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
    this.readyTimer = setTimeout(() => {
      this.closed(socket, CLOSE_TRY_AGAIN_LATER);
      socket.close();
    }, ANSWER_TIMEOUT_MS);
    socket.onopen = () => {
      if (this.socket !== socket) return;
      this.sendFrame(helloFrame);
    };
    socket.onmessage = (event) => {
      if (this.socket !== socket) return;
      this.receive(event.data);
    };
    socket.onclose = (event) => this.closed(socket, event.code);
    socket.onerror = () => undefined;
  }

  private disconnect(): void {
    this.clearRetry();
    this.clearStableTimer();
    this.clearReadyTimer();
    this.clearHeartbeatTimers();
    this.clearPaceTimer();
    this.removeNetworkListeners();
    this.connectingGrant = false;
    const socket = this.socket;
    this.socket = undefined;
    this.helloEntry = undefined;
    this.ready = false;
    this.heartbeatMs = 0;
    this.refused = false;
    this.refusedRetries = 0;
    this.forceFreshHello = false;
    this.retries = 0;
    this.resetRateLimitState();
    if (socket) {
      this.detachSocketHandlers(socket);
      socket.close(1000, "no watched channels");
    }
  }

  private receive(data: unknown): void {
    const frame = parseFrame(data);
    if (!frame) return;
    if (this.ready && this.heartbeatMs > 0) this.armIdlePing();
    if (frame.type === "pong") return;
    if (frame.type === "ready") {
      this.ready = true;
      this.forceFreshHello = false;
      this.clearReadyTimer();
      this.heartbeatMs =
        typeof frame.heartbeatSeconds === "number" && frame.heartbeatSeconds > 0 ? frame.heartbeatSeconds * 1000 : 0;
      if (this.heartbeatMs > 0) this.armIdlePing();
      this.maxSubscriptions =
        typeof frame.maxSubscriptions === "number" && frame.maxSubscriptions > 0
          ? frame.maxSubscriptions
          : Number.POSITIVE_INFINITY;
      this.resetRateLimitState();
      this.clearPaceTimer();
      for (const entry of this.entries.values()) entry.hasPlace = false;
      this.fillPlaces();
      return;
    }
    if (frame.type === "refused" && frame.code === "rate_limited") {
      const entry = typeof frame.subscription === "string" ? this.entries.get(frame.subscription) : undefined;
      this.handleRateLimited(entry);
      return;
    }
    const entry = typeof frame.subscription === "string" ? this.entries.get(frame.subscription) : undefined;
    if (!entry) return;
    this.receiveChannelFrame(entry, frame);
  }

  private receiveChannelFrame(entry: ChannelEntry, frame: ServerFrame): void {
    const revision = typeof frame.revision === "number" ? frame.revision : undefined;
    if (frame.type === "subscribed") {
      this.startStableTimer();
      this.rateLimitRetries = 0;
      if (entry.grant && grantRemainingMs(entry.grant) > 0) {
        entry.grantRetries = 0;
      }
      entry.events.pushed(true);
      entry.events.changed({ reason: "subscribed", revision });
      this.scheduleRenew(entry);
    } else if (frame.type === "channel.changed") {
      entry.events.changed({ reason: "pushed", revision });
    } else if (frame.type === "refused" && frame.code === "duplicate_subscription") {
      entry.events.pushed(true);
      this.scheduleRenew(entry);
    } else if (frame.type === "refused" && frame.code === "subscription_limit") {
      // The grant is good, and another channel would be refused as well: only waiting helps.
      this.clearRenewTimer(entry);
      entry.hasPlace = false;
      entry.limitedUntil = Date.now() + this.slowRetryDelay();
      entry.events.pushed(false);
      this.scheduleLimitedRetry(entry);
    } else if (frame.type === "refused") {
      this.clearRenewTimer(entry);
      entry.grant = undefined;
      entry.events.pushed(false);
      if (frame.code === "grant_expired") {
        // The grant ran out or is clock-skewed: back off before fetching a fresh grant and subscribing again.
        this.scheduleExpiredGrantRetry(entry);
      } else {
        this.scheduleGrantRetry(entry);
      }
    }
  }

  /** Subscribes waiting channels while the connection has places and budget; the rest keep polling. */
  private fillPlaces(): void {
    let used = [...this.entries.values()].filter((entry) => entry.hasPlace).length;
    for (const entry of this.entries.values()) {
      if (entry.hasPlace || entry.grantRetryTimer !== undefined) continue;
      if (entry.limitedUntil > Date.now()) {
        entry.events.pushed(false);
        this.scheduleLimitedRetry(entry);
      } else if (used < this.maxSubscriptions) {
        const delay = this.nextAttemptDelayMs();
        if (delay > 0) {
          entry.events.pushed(false);
          this.schedulePaceRetry(delay);
          continue;
        }
        used += 1;
        entry.hasPlace = true;
        void this.subscribeChannel(entry);
      } else {
        entry.events.pushed(false);
      }
    }
  }

  private async subscribeChannel(entry: ChannelEntry, forceFresh = false): Promise<void> {
    this.clearGrantRetryTimer(entry);
    const socket = this.socket;
    const grant = await this.ensureGrant(entry, forceFresh);
    // A newer connection subscribes the channel itself.
    if (!entry.active || !this.ready || this.socket !== socket) return;
    if (!grant) {
      entry.events.pushed(false);
      this.scheduleGrantRetry(entry);
      return;
    }
    const delay = this.consumeAttemptDelayMs();
    if (delay > 0) {
      entry.hasPlace = false;
      entry.events.pushed(false);
      this.schedulePaceRetry(delay);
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
    const preDelay = this.nextAttemptDelayMs();
    if (preDelay > 0) {
      this.scheduleRenewDelay(entry, preDelay);
      return;
    }
    const socket = this.socket;
    const grant = await this.ensureGrant(entry, true);
    if (!entry.active || !this.ready || this.socket !== socket) return;
    if (!grant) {
      if (!entry.grant || grantRemainingMs(entry.grant) <= 0) entry.events.pushed(false);
      // Keep polling/retrying grant fetch before expiry; if it expires, `grant_expired` also recovers.
      this.scheduleRenewRetry(entry);
      return;
    }
    if (grantRemainingMs(grant) > 0) {
      entry.grantRetries = 0;
    }
    const delay = this.consumeAttemptDelayMs();
    if (delay > 0) {
      this.scheduleRenewDelay(entry, delay);
      return;
    }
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
    const promise = withinTime(ANSWER_TIMEOUT_MS, () => entry.target.getGrant())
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
    let delay: number;
    if (remaining <= 0) {
      delay = this.boundedBackoffDelay(entry.grantRetries);
      entry.grantRetries += 1;
    } else {
      delay = Math.floor(remaining * GRANT_RENEW_FRACTION);
    }
    entry.renewTimer = setTimeout(() => {
      entry.renewTimer = undefined;
      void this.renewChannel(entry);
    }, delay);
  }

  private scheduleExpiredGrantRetry(entry: ChannelEntry): void {
    this.clearGrantRetryTimer(entry);
    if (!entry.active || !this.ready) return;
    const delay = this.boundedBackoffDelay(entry.grantRetries);
    entry.grantRetries += 1;
    entry.grantRetryTimer = setTimeout(() => {
      entry.grantRetryTimer = undefined;
      if (entry.active && this.ready) void this.subscribeChannel(entry, true);
    }, delay);
  }

  private scheduleRenewDelay(entry: ChannelEntry, delay: number): void {
    this.clearRenewTimer(entry);
    if (!entry.active || !this.ready) return;
    entry.renewTimer = setTimeout(() => {
      entry.renewTimer = undefined;
      void this.renewChannel(entry);
    }, delay);
  }

  /** Backs off on rate_limited without closing the socket, dropping active channels, or discarding grants. */
  private handleRateLimited(entry?: ChannelEntry): void {
    const delay = this.boundedBackoffDelay(this.rateLimitRetries);
    this.rateLimitRetries += 1;
    this.rateLimitedUntil = Math.max(this.rateLimitedUntil, Date.now() + delay);
    if (entry) {
      this.clearRenewTimer(entry);
      entry.hasPlace = false;
      entry.events.pushed(false);
    }
    this.clearPaceTimer();
    this.schedulePaceRetry(this.rateLimitedUntil - Date.now());
  }

  private subscribeBudget(): number {
    return Number.isFinite(this.maxSubscriptions)
      ? Math.max(1, this.maxSubscriptions * 2)
      : DEFAULT_MAX_SUBSCRIBES_PER_MINUTE;
  }

  private nextAttemptDelayMs(): number {
    const now = Date.now();
    this.pruneAttemptTimestamps(now);
    let delay = Math.max(0, this.rateLimitedUntil - now);
    if (this.attemptTimestamps.length >= this.subscribeBudget()) {
      const oldest = this.attemptTimestamps[0] as number;
      delay = Math.max(delay, oldest + SUBSCRIBE_WINDOW_MS - now);
    }
    return delay;
  }

  private consumeAttemptDelayMs(): number {
    const delay = this.nextAttemptDelayMs();
    if (delay > 0) return delay;
    this.attemptTimestamps.push(Date.now());
    return 0;
  }

  private pruneAttemptTimestamps(now: number): void {
    const cutoff = now - SUBSCRIBE_WINDOW_MS;
    while (this.attemptTimestamps.length > 0 && (this.attemptTimestamps[0] as number) <= cutoff) {
      this.attemptTimestamps.shift();
    }
  }

  private schedulePaceRetry(delay: number): void {
    if (!this.ready || this.entries.size === 0) return;
    const waitMs = Math.max(0, delay);
    const fireAt = Date.now() + waitMs;
    if (this.paceTimer !== undefined && this.paceFireAt <= fireAt) return;
    this.clearPaceTimer();
    this.paceFireAt = fireAt;
    this.paceTimer = setTimeout(() => {
      this.paceTimer = undefined;
      this.paceFireAt = 0;
      if (this.ready) this.fillPlaces();
    }, waitMs);
  }

  private clearPaceTimer(): void {
    if (this.paceTimer !== undefined) clearTimeout(this.paceTimer);
    this.paceTimer = undefined;
    this.paceFireAt = 0;
  }

  private resetRateLimitState(): void {
    this.attemptTimestamps = [];
    this.rateLimitedUntil = 0;
    this.rateLimitRetries = 0;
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

  /** Gives the channel's place to a waiting one and asks for it again, with a new grant, later. */
  private scheduleGrantRetry(entry: ChannelEntry): void {
    this.clearGrantRetryTimer(entry);
    if (!entry.active || !this.ready) return;
    entry.grant = undefined;
    entry.hasPlace = false;
    this.schedulePlaceRetry(entry, this.jitteredDelay(entry.grantRetries));
    entry.grantRetries += 1;
    this.fillPlaces();
  }

  private scheduleLimitedRetry(entry: ChannelEntry): void {
    this.schedulePlaceRetry(entry, entry.limitedUntil - Date.now());
  }

  private schedulePlaceRetry(entry: ChannelEntry, delay: number): void {
    entry.grantRetryTimer = setTimeout(() => {
      entry.grantRetryTimer = undefined;
      if (this.ready) this.fillPlaces();
    }, delay);
  }

  private closed(socket: AppWebSocket, code: number): void {
    if (this.socket !== socket) return;
    this.detachSocketHandlers(socket);
    const helloEntry = this.helloEntry;
    this.socket = undefined;
    this.helloEntry = undefined;
    this.ready = false;
    this.clearStableTimer();
    this.clearReadyTimer();
    this.clearHeartbeatTimers();
    this.clearPaceTimer();
    this.heartbeatMs = 0;
    this.resetRateLimitState();
    for (const entry of this.entries.values()) {
      this.clearChannelTimers(entry);
      entry.events.pushed(false);
    }
    if (code === CLOSE_REFUSED) {
      this.invalidateAllGrants(helloEntry);
      this.forceFreshHello = true;
      this.refusedRetries += 1;
    } else if (code === CLOSE_EXPIRED) {
      this.invalidateAllGrants(helloEntry);
      this.forceFreshHello = true;
    } else if (code === CLOSE_TRY_AGAIN_LATER) {
      // Transient capacity or hello-timeout close: reconnect with jittered backoff without permanent refusal.
    }
    this.scheduleReconnect();
  }

  private scheduleReconnect(): void {
    if (this.entries.size === 0 || this.retryTimer) return;
    const delay = this.reconnectDelay();
    this.retries += 1;
    this.retryTimer = setTimeout(() => {
      this.retryTimer = undefined;
      this.connect();
    }, delay);
  }

  private reconnectDelay(): number {
    const delay = this.refusedRetries <= MAX_REFUSED_RETRIES ? this.jitteredDelay(this.retries) : this.slowRetryDelay();
    return Math.max(delay, this.limitedForMs());
  }

  private slowRetryDelay(): number {
    return MIN_REFUSED_RETRY_MS + Math.floor(this.random() * (MAX_REFUSED_RETRY_MS - MIN_REFUSED_RETRY_MS));
  }

  /** How long no channel may subscribe; the server closes a connection without subscriptions. */
  private limitedForMs(): number {
    if (this.entries.size === 0) return 0;
    return Math.min(...[...this.entries.values()].map((entry) => entry.limitedUntil)) - Date.now();
  }

  /**
   * Forgets earlier failures only once a subscribed connection has stayed open. A server that
   * accepts a connection and then closes it would otherwise be retried at full speed for ever.
   */
  private startStableTimer(): void {
    if (this.stableTimer !== undefined) return;
    this.stableTimer = setTimeout(() => {
      this.stableTimer = undefined;
      this.retries = 0;
      this.refusedRetries = 0;
    }, STABLE_CONNECTION_MS);
  }

  private clearStableTimer(): void {
    if (this.stableTimer !== undefined) clearTimeout(this.stableTimer);
    this.stableTimer = undefined;
  }

  private clearReadyTimer(): void {
    if (this.readyTimer !== undefined) clearTimeout(this.readyTimer);
    this.readyTimer = undefined;
  }

  private armIdlePing(): void {
    this.clearHeartbeatTimers();
    const socket = this.socket;
    if (!socket || !this.ready || this.heartbeatMs <= 0) return;
    this.idleTimer = setTimeout(() => {
      this.idleTimer = undefined;
      if (this.socket !== socket || !this.ready) return;
      this.pongTimer = setTimeout(() => {
        this.pongTimer = undefined;
        if (this.socket !== socket) return;
        this.closed(socket, CLOSE_TRY_AGAIN_LATER);
        socket.close();
      }, ANSWER_TIMEOUT_MS);
      this.sendFrame({ type: "ping" });
    }, this.heartbeatMs);
  }

  private clearHeartbeatTimers(): void {
    if (this.idleTimer !== undefined) clearTimeout(this.idleTimer);
    if (this.pongTimer !== undefined) clearTimeout(this.pongTimer);
    this.idleTimer = undefined;
    this.pongTimer = undefined;
  }

  private ensureNetworkListeners(): void {
    if (this.listeningNetwork || typeof window === "undefined" || typeof window.addEventListener !== "function") return;
    window.addEventListener("offline", this.onOffline);
    window.addEventListener("online", this.onOnline);
    this.listeningNetwork = true;
  }

  private removeNetworkListeners(): void {
    if (!this.listeningNetwork) return;
    window.removeEventListener("offline", this.onOffline);
    window.removeEventListener("online", this.onOnline);
    this.listeningNetwork = false;
  }

  private boundedBackoffDelay(attempt: number): number {
    return Math.min(MIN_RETRY_MS * 2 ** Math.min(attempt, 30), MAX_RETRY_MS);
  }

  private jitteredDelay(attempt: number): number {
    // Full jitter, between 0 and the capped exponential delay, so clients dropped together do
    // not return together.
    return Math.floor(this.random() * this.boundedBackoffDelay(attempt));
  }

  private detachSocketHandlers(socket: AppWebSocket): void {
    socket.onopen = null;
    socket.onmessage = null;
    socket.onclose = null;
    socket.onerror = null;
  }

  private invalidateAllGrants(helloEntry: ChannelEntry | undefined): void {
    if (helloEntry) helloEntry.grant = undefined;
    for (const entry of this.entries.values()) {
      entry.grant = undefined;
    }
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

type ServerFrame = {
  type?: unknown;
  subscription?: unknown;
  code?: unknown;
  revision?: unknown;
  channel?: unknown;
  maxSubscriptions?: unknown;
  heartbeatSeconds?: unknown;
};

/** Runs the work and rejects when it throws, fails or takes too long. */
export function withinTime<T>(limitMs: number, work: () => T | Promise<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`custd: no answer after ${limitMs} ms`)), limitMs);
    new Promise<T>((settle) => settle(work())).then(resolve, reject).finally(() => clearTimeout(timer));
  });
}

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

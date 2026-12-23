import type { AppRealtimeGrant } from "./admin-app-realtime.js";
import type { AppItemError } from "./app-items.js";
import {
  AppPushChannel,
  type AppPushTarget,
  type AppWebSocketFactory,
  appRealtimeUrl,
  globalWebSocketFactory,
} from "./app-push.js";
import type { AppConditionalRead } from "./request.js";

// Self-refreshing reads of app items by conditional polling. One poller serves every watcher
// of the same resource and link; it asks with If-None-Match, so an unchanged item costs one
// 304. Polling pauses while the page is hidden, resumes at once when it is shown again, and
// backs off while requests fail. When the client has a realtime channel, a pushed change
// replaces the timer: the poller polls when told, and falls back to its timer whenever push
// is not carrying it.

export const APP_LIVE_STATUSES = {
  /** No answer yet. */
  loading: "loading",
  /** The last poll confirmed the data. */
  fresh: "fresh",
  /** The last poll confirmed there is nothing yet, such as no forecast run. */
  empty: "empty",
  /** The data is from an earlier poll; the last one failed and is being retried. */
  stale: "stale",
  /** The last poll got no answer; retried with backoff and as soon as the browser is online. */
  offline: "offline",
  /** Refused (link revoked or expired, key refused), or failing before any data arrived. */
  error: "error",
} as const;

export type AppLiveStatus = (typeof APP_LIVE_STATUSES)[keyof typeof APP_LIVE_STATUSES];

/**
 * A watched read. `lastUpdatedAt` is when the server last confirmed the data, including a 304.
 * Data from an earlier poll is kept through stale, offline and error states.
 */
export type AppLiveState<T> =
  | { status: typeof APP_LIVE_STATUSES.loading }
  | { status: typeof APP_LIVE_STATUSES.fresh; data: T; lastUpdatedAt: Date }
  | { status: typeof APP_LIVE_STATUSES.empty; lastUpdatedAt: Date }
  | { status: typeof APP_LIVE_STATUSES.stale; data: T; lastUpdatedAt: Date; error: AppItemError }
  | { status: typeof APP_LIVE_STATUSES.offline; data?: T; lastUpdatedAt?: Date; error: AppItemError }
  | {
      status: typeof APP_LIVE_STATUSES.error;
      data?: T;
      lastUpdatedAt?: Date;
      error: AppItemError;
      /** False when retrying cannot help; polling has stopped until `refresh()`. */
      retrying: boolean;
    };

export type AppLiveWatchOptions = {
  /** Read an item of the presented link collection by its UUID. */
  item?: string;
  /** Poll interval; the first watcher of a shared poller sets it. Default 5000. */
  intervalMs?: number;
  /** Longest wait between retries while polls fail. Default 60000. */
  maxBackoffMs?: number;
};

/** A handle on a shared poller. Polling runs while at least one listener is subscribed. */
export type AppLiveWatch<T> = {
  getState: () => AppLiveState<T>;
  subscribe: (listener: () => void) => () => void;
  /** Polls now, for example after a change made elsewhere. */
  refresh: () => void;
};

export const APP_LIVE_DEFAULT_INTERVAL_MS = 5000;
/** The safety poll interval while pushed changes carry a read. */
export const APP_LIVE_PUSHED_INTERVAL_MS = 60_000;
const DEFAULT_MAX_BACKOFF_MS = 60_000;

const LOADING: AppLiveState<never> = Object.freeze({ status: APP_LIVE_STATUSES.loading });

/** A conditional read, or an answer that there is nothing to read yet. */
export type AppLiveRead<T> = AppConditionalRead<T> | { status: typeof APP_LIVE_STATUSES.empty };

type Loader<T> = (etag: string | undefined) => Promise<AppLiveRead<T>>;

class AppLivePoller<T> {
  state: AppLiveState<T> = LOADING;
  private readonly listeners = new Set<() => void>();
  private etag: string | undefined;
  private data: { value: T; at: Date } | undefined;
  private failures = 0;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private inFlight = false;
  private again = false;
  private halted = false;
  /** True while the realtime channel carries this read, so no timer is needed. */
  private pushed = false;
  private stopPush: (() => void) | undefined;
  private readonly onVisibility = () => {
    if (pageHidden()) this.clearTimer();
    else if (!this.halted) this.pollNow();
  };
  private readonly onOnline = () => {
    if (!this.halted) this.pollNow();
  };

  constructor(
    readonly token: string,
    private readonly load: Loader<T>,
    private readonly intervalMs: number,
    private readonly maxBackoffMs: number,
    private readonly push?: { channel: AppPushChannel; target: AppPushTarget },
  ) {}

  get idle(): boolean {
    return this.listeners.size === 0;
  }

  add(listener: () => void): void {
    this.listeners.add(listener);
    if (this.listeners.size > 1) return;
    globalThis.document?.addEventListener("visibilitychange", this.onVisibility);
    globalThis.addEventListener?.("online", this.onOnline);
    if (!pageHidden()) void this.poll();
    this.stopPush = this.push?.channel.watch(this.push.target, {
      changed: () => this.pollNow(),
      pushed: (on) => this.setPushed(on),
    });
  }

  remove(listener: () => void): void {
    this.listeners.delete(listener);
    if (this.listeners.size > 0) return;
    this.clearTimer();
    globalThis.document?.removeEventListener("visibilitychange", this.onVisibility);
    globalThis.removeEventListener?.("online", this.onOnline);
    this.stopPush?.();
    this.stopPush = undefined;
    this.pushed = false;
  }

  /** Push took over (no timer) or dropped (poll now, then on the timer again). */
  private setPushed(on: boolean): void {
    const dropped = this.pushed && !on;
    this.pushed = on;
    if (on) this.clearTimer();
    else if (dropped) this.pollNow();
  }

  /** Polls now, and resumes polling stopped by a refusal. */
  pollNow(): void {
    this.halted = false;
    if (this.idle || pageHidden()) return;
    this.clearTimer();
    void this.poll();
  }

  private async poll(): Promise<void> {
    if (this.inFlight) {
      this.again = true;
      return;
    }
    this.inFlight = true;
    try {
      this.succeed(await this.load(this.etag));
    } catch (error) {
      this.fail(error as AppItemError);
    } finally {
      this.inFlight = false;
    }
    if (this.idle) return;
    if (this.again) {
      this.again = false;
      void this.poll();
      return;
    }
    this.schedule();
  }

  private succeed(read: AppLiveRead<T>): void {
    this.failures = 0;
    const at = new Date();
    if (read.status === APP_LIVE_STATUSES.empty) {
      // Only a 200 carries an ETag worth repeating: an empty answer must be asked for again.
      this.etag = undefined;
      this.data = undefined;
      this.publish({ status: APP_LIVE_STATUSES.empty, lastUpdatedAt: at });
      return;
    }
    if (read.status === "modified") {
      this.etag = read.etag ?? undefined;
      this.data = { value: read.data, at };
    } else if (this.data) {
      this.data = { value: this.data.value, at };
    }
    if (this.data) this.publish({ status: APP_LIVE_STATUSES.fresh, data: this.data.value, lastUpdatedAt: at });
  }

  private fail(error: AppItemError): void {
    this.failures += 1;
    const kept = this.data ? { data: this.data.value, lastUpdatedAt: this.data.at } : {};
    if (error.terminal) {
      this.halted = true;
      this.publish({ status: APP_LIVE_STATUSES.error, error, retrying: false, ...kept });
    } else if (error.status === null) {
      this.publish({ status: APP_LIVE_STATUSES.offline, error, ...kept });
    } else if (this.data) {
      this.publish({ status: APP_LIVE_STATUSES.stale, error, data: this.data.value, lastUpdatedAt: this.data.at });
    } else {
      this.publish({ status: APP_LIVE_STATUSES.error, error, retrying: true });
    }
  }

  private schedule(): void {
    this.clearTimer();
    if (this.halted || pageHidden()) return;
    // Pushed changes replace the fast timer; a slow safety poll still notices a socket that went
    // quiet without closing, and a failing poll still retries with backoff.
    const interval = this.pushed ? Math.max(APP_LIVE_PUSHED_INTERVAL_MS, this.intervalMs) : this.intervalMs;
    const delay = Math.min(interval * 2 ** this.failures, Math.max(this.maxBackoffMs, interval));
    this.timer = setTimeout(() => {
      this.timer = undefined;
      void this.poll();
    }, delay);
  }

  private clearTimer(): void {
    if (this.timer !== undefined) clearTimeout(this.timer);
    this.timer = undefined;
  }

  private publish(state: AppLiveState<T>): void {
    this.state = state;
    for (const listener of [...this.listeners]) listener();
  }
}

/** The pollers of one client, keyed by resource, collection item and link. */
export class AppLiveRegistry {
  private readonly pollers = new Map<string, AppLivePoller<unknown>>();

  /** `push`, when given, carries pushed changes for every read watched with a push target. */
  constructor(private readonly push?: AppPushChannel) {}

  watch<T>(
    key: string,
    token: string,
    options: AppLiveWatchOptions,
    load: Loader<T>,
    pushTarget?: AppPushTarget,
  ): AppLiveWatch<T> {
    const interval = options.intervalMs ?? APP_LIVE_DEFAULT_INTERVAL_MS;
    const maxBackoff = options.maxBackoffMs ?? DEFAULT_MAX_BACKOFF_MS;
    const current = () => this.pollers.get(key) as AppLivePoller<T> | undefined;
    return {
      getState: () => current()?.state ?? LOADING,
      subscribe: (listener) => {
        let poller = current();
        if (!poller) {
          const push = this.push && pushTarget ? { channel: this.push, target: pushTarget } : undefined;
          poller = new AppLivePoller<T>(token, load, interval, maxBackoff, push);
          this.pollers.set(key, poller as AppLivePoller<unknown>);
        }
        const subscribed = poller;
        subscribed.add(listener);
        return () => {
          subscribed.remove(listener);
          if (subscribed.idle && this.pollers.get(key) === subscribed) this.pollers.delete(key);
        };
      },
      refresh: () => current()?.pollNow(),
    };
  }

  /** Polls every watched read now, and resubscribes pushed reads whose user token changed. */
  refreshAll(): void {
    this.push?.refreshCredentials();
    for (const poller of this.pollers.values()) poller.pollNow();
  }

  /** Polls every watched read of this link now, after a change made through it. */
  refreshToken(token: string): void {
    for (const poller of this.pollers.values()) {
      if (poller.token === token) poller.pollNow();
    }
  }
}

function pageHidden(): boolean {
  return globalThis.document?.hidden === true;
}

/** Delivery mode of a watched realtime channel. */
export const APP_CHANNEL_WATCH_MODES = {
  /** Opening or authenticating the push connection. */
  connecting: "connecting",
  /** Push subscription is active; only the slow safety poll runs. */
  live: "live",
  /** Push is down, unavailable, or grant failed; periodic polling is carrying updates. */
  polling: "polling",
} as const;

export type AppChannelWatchMode = (typeof APP_CHANNEL_WATCH_MODES)[keyof typeof APP_CHANNEL_WATCH_MODES];

/** Why a channel watch asked the caller to re-read from the app's own API. */
export type AppChannelChangeReason = "subscribed" | "pushed" | "poll" | "safety_poll" | "refresh";

/** Notification handed to `watchChannel`'s `onChange` callback. */
export type AppChannelChangeEvent = {
  channel: string;
  reason: AppChannelChangeReason;
  revision?: number;
};

/** Current delivery mode and newest revision observed on a watched channel. */
export type AppChannelWatchState = {
  mode: AppChannelWatchMode;
  lastRevision?: number;
};

/** Control handle returned by `watchChannel`. */
export type AppChannelWatchHandle = {
  /** Stops watching the channel and closes the socket when no watches remain. */
  stop: () => void;
  /** Runs `onChange` immediately. */
  refresh: () => void;
  /** Returns the current delivery mode and newest observed revision. */
  getState: () => AppChannelWatchState;
};

/** Configuration for `watchChannel`. */
export type WatchChannelOptions = {
  /** Channel name the app server publishes to, e.g. `"run.42"`. */
  channel: string;
  /** Fetches a short-lived listen-only grant from the app's own API. */
  getGrant: () => Promise<AppRealtimeGrant>;
  /** Called whenever the channel may have changed (push, reconnect, safety poll, or fallback poll). */
  onChange: (event: AppChannelChangeEvent) => void | Promise<void>;
  /** Optional listener notified when delivery mode switches between push (`live`) and polling (`polling`). */
  onStateChange?: (state: AppChannelWatchState) => void;
  /** Realtime WebSocket URL (`wss://.../api/v1/realtime`). Overrides `apiBaseUrl`. */
  realtimeUrl?: string;
  /** Custd API base URL; derives `realtimeUrl` via `appRealtimeUrl(apiBaseUrl)`. */
  apiBaseUrl?: string;
  /** Optional Site key for browser hello; omitted for grant-only connections. */
  siteKey?: string;
  /** Optional shared `AppPushChannel` so multiple watches reuse one WebSocket. */
  pushChannel?: AppPushChannel;
  /** WebSocket factory; defaults to `globalWebSocketFactory()`. Pass `null` to poll only. */
  webSocket?: AppWebSocketFactory | null;
  /** Polling interval while push is down or unavailable. Default 5000ms. */
  pollIntervalMs?: number;
  /** Safety poll interval while push is live. Default 60000ms. */
  safetyPollIntervalMs?: number;
  /** Longest wait between retries when `onChange` rejects. Default 60000ms. */
  maxBackoffMs?: number;
  /** Optional RNG for jittered reconnect/grant-retry backoff (deterministic tests). */
  random?: () => number;
};

/**
 * Watches an app realtime channel, combining push (`AppPushChannel`) with periodic polling fallback.
 *
 * Push replaces the fast polling timer while keeping a 60-second safety poll. Whenever the socket
 * is down or `getGrant` fails, polling takes over automatically and the socket/grant retries with
 * jittered backoff. Closing the last watch closes the socket cleanly (`1000`).
 */
export function watchChannel(options: WatchChannelOptions): AppChannelWatchHandle {
  const pollIntervalMs = options.pollIntervalMs ?? APP_LIVE_DEFAULT_INTERVAL_MS;
  const safetyPollIntervalMs = options.safetyPollIntervalMs ?? APP_LIVE_PUSHED_INTERVAL_MS;
  const maxBackoffMs = options.maxBackoffMs ?? DEFAULT_MAX_BACKOFF_MS;
  const pushChannel = resolveChannelPush(options);

  let stopped = false;
  let pushed = false;
  let mode: AppChannelWatchMode = pushChannel ? APP_CHANNEL_WATCH_MODES.connecting : APP_CHANNEL_WATCH_MODES.polling;
  let lastRevision: number | undefined;
  let failures = 0;
  let inFlight = false;
  let pending: { reason: AppChannelChangeReason; revision?: number } | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const getState = (): AppChannelWatchState => (lastRevision === undefined ? { mode } : { mode, lastRevision });

  const emitState = () => {
    options.onStateChange?.(getState());
  };

  const clearTimer = () => {
    if (timer !== undefined) clearTimeout(timer);
    timer = undefined;
  };

  const schedule = () => {
    clearTimer();
    if (stopped || pageHidden()) return;
    const interval = pushed ? Math.max(safetyPollIntervalMs, pollIntervalMs) : pollIntervalMs;
    const delay = Math.min(interval * 2 ** failures, Math.max(maxBackoffMs, interval));
    const reason: AppChannelChangeReason = pushed ? "safety_poll" : "poll";
    timer = setTimeout(() => {
      timer = undefined;
      void runChange(reason, lastRevision);
    }, delay);
  };

  const runChange = async (reason: AppChannelChangeReason, revision?: number): Promise<void> => {
    if (stopped) return;
    if (inFlight) {
      pending = { reason, revision };
      return;
    }
    clearTimer();
    inFlight = true;
    try {
      await options.onChange(
        revision === undefined ? { channel: options.channel, reason } : { channel: options.channel, reason, revision },
      );
      failures = 0;
    } catch {
      failures += 1;
    } finally {
      inFlight = false;
    }
    if (stopped) return;
    if (pending) {
      const next = pending;
      pending = undefined;
      void runChange(next.reason, next.revision);
      return;
    }
    schedule();
  };

  const triggerNow = (reason: AppChannelChangeReason, revision?: number) => {
    if (stopped || pageHidden()) return;
    clearTimer();
    void runChange(reason, revision);
  };

  const setPushed = (on: boolean) => {
    if (stopped) return;
    const dropped = pushed && !on;
    const nextMode = on ? APP_CHANNEL_WATCH_MODES.live : APP_CHANNEL_WATCH_MODES.polling;
    const modeChanged = mode !== nextMode;
    pushed = on;
    mode = nextMode;
    if (modeChanged) emitState();
    if (on) {
      clearTimer();
      if (!inFlight) schedule();
    } else if (dropped) {
      triggerNow("poll", lastRevision);
    } else if (!inFlight && timer === undefined) {
      schedule();
    }
  };

  const onVisibility = () => {
    if (pageHidden()) clearTimer();
    else triggerNow("poll", lastRevision);
  };

  const onOnline = () => {
    triggerNow("poll", lastRevision);
  };

  globalThis.document?.addEventListener("visibilitychange", onVisibility);
  globalThis.addEventListener?.("online", onOnline);

  if (!pageHidden()) void runChange("poll");

  const stopPush = pushChannel?.watchChannel(
    { channel: options.channel, getGrant: options.getGrant },
    {
      changed: ({ reason, revision }) => {
        if (stopped) return;
        if (reason === "pushed" && revision !== undefined && lastRevision !== undefined && revision <= lastRevision) {
          return;
        }
        if (revision !== undefined && (lastRevision === undefined || revision > lastRevision)) {
          lastRevision = revision;
        }
        triggerNow(reason, revision);
      },
      pushed: setPushed,
    },
  );

  return {
    stop: () => {
      if (stopped) return;
      stopped = true;
      clearTimer();
      globalThis.document?.removeEventListener("visibilitychange", onVisibility);
      globalThis.removeEventListener?.("online", onOnline);
      stopPush?.();
    },
    refresh: () => {
      if (stopped) return;
      clearTimer();
      void runChange("refresh", lastRevision);
    },
    getState,
  };
}

function resolveChannelPush(options: WatchChannelOptions): AppPushChannel | undefined {
  if (options.pushChannel) return options.pushChannel;
  if (options.webSocket === null) return undefined;
  const url = options.realtimeUrl ?? (options.apiBaseUrl ? appRealtimeUrl(options.apiBaseUrl) : undefined);
  if (!url) return undefined;
  const createSocket = options.webSocket ?? globalWebSocketFactory();
  if (!createSocket) return undefined;
  return new AppPushChannel(url, options.siteKey, createSocket, options.random);
}

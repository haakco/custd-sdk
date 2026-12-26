import type { AppRealtimeGrant } from "./admin-app-realtime.js";
import type { AppItemError } from "./app-items.js";
import {
  AppPushChannel,
  type AppWebSocketFactory,
  appRealtimeUrl,
  globalWebSocketFactory,
  withinTime,
} from "./app-push.js";

// Realtime channel watching with automatic polling fallback. Push replaces the fast polling timer
// while keeping a slow safety poll; whenever the socket is down or grant issuance fails, polling
// takes over and the socket reconnects with jittered backoff.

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
/** The safety poll interval while pushed changes carry a watch. */
export const APP_LIVE_PUSHED_INTERVAL_MS = 60_000;
const DEFAULT_MAX_BACKOFF_MS = 60_000;
const DEFAULT_LOAD_TIMEOUT_MS = 30_000;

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
  /**
   * Called whenever the channel may have changed (push, reconnect, safety poll, or fallback poll).
   * `watchChannel` aborts the signal when the load takes longer than `loadTimeoutMs` or the watch stops.
   */
  onChange: (event: AppChannelChangeEvent, signal?: AbortSignal) => void | Promise<void>;
  /** Optional listener notified when delivery mode switches between push (`live`) and polling (`polling`). */
  onStateChange?: (state: AppChannelWatchState) => void;
  /** Realtime WebSocket URL (`wss://.../api/v1/realtime`). Overrides `apiBaseUrl`. */
  realtimeUrl?: string;
  /** Custd API base URL; derives `realtimeUrl` via `appRealtimeUrl(apiBaseUrl)`. */
  apiBaseUrl?: string;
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
  /** How long `onChange` may take before it counts as failed and is retried. Default 30000ms. */
  loadTimeoutMs?: number;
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
  const loadTimeoutMs = options.loadTimeoutMs ?? DEFAULT_LOAD_TIMEOUT_MS;
  const pushChannel = resolveChannelPush(options);

  let stopped = false;
  let pushed = false;
  let mode: AppChannelWatchMode = pushChannel ? APP_CHANNEL_WATCH_MODES.connecting : APP_CHANNEL_WATCH_MODES.polling;
  let lastRevision: number | undefined;
  let failures = 0;
  let inFlight = false;
  let loading: AbortController | undefined;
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
    // A failed load is retried from the poll interval: push says nothing about a load that is due.
    const interval = pushed && failures === 0 ? Math.max(safetyPollIntervalMs, pollIntervalMs) : pollIntervalMs;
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
    const controller = new AbortController();
    loading = controller;
    const event: AppChannelChangeEvent =
      revision === undefined ? { channel: options.channel, reason } : { channel: options.channel, reason, revision };
    try {
      await withinTime(loadTimeoutMs, () => options.onChange(event, controller.signal));
      failures = 0;
    } catch (error) {
      controller.abort(error);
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
      if (inFlight) loading?.abort();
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
  return new AppPushChannel(url, createSocket, options.random);
}

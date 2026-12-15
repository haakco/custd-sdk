import {
  APP_CHANNEL_WATCH_MODES,
  type AppChannelWatchHandle,
  type AppChannelWatchMode,
  type AppPushChannel,
  type AppRealtimeGrant,
  type AppWebSocketFactory,
  watchChannel as defaultWatchChannel,
  HOSTED_APP_STATUSES,
  type WatchChannelOptions,
} from "@haakco/custd-sdk/browser";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CUSTD_HOSTED_APP_LOADING, useOptionalCustdHostedApp } from "./hosted-app.js";

/** Status values returned by `useChannel`. */
export const CUSTD_CHANNEL_STATUSES = {
  /** No channel name supplied: nothing is watched. */
  idle: "idle",
  /** Initial load is in flight; no data yet. */
  loading: "loading",
  /** Loaded and receiving pushed realtime updates. */
  live: "live",
  /** Loaded while push is connecting or falling back to periodic polling. */
  checking: "checking",
  /** Load failed; previous `data` is preserved when available and `refresh()` retries. */
  error: "error",
} as const;

export type CustdChannelStatus = (typeof CUSTD_CHANNEL_STATUSES)[keyof typeof CUSTD_CHANNEL_STATUSES];

export type CustdChannelState<T> =
  | { status: typeof CUSTD_CHANNEL_STATUSES.idle }
  | { status: typeof CUSTD_CHANNEL_STATUSES.loading }
  | { status: typeof CUSTD_CHANNEL_STATUSES.live; data: T; lastUpdatedAt: Date; revision?: number }
  | { status: typeof CUSTD_CHANNEL_STATUSES.checking; data: T; lastUpdatedAt: Date; revision?: number }
  | { status: typeof CUSTD_CHANNEL_STATUSES.error; error: Error; data?: T; lastUpdatedAt?: Date; revision?: number };

/** A watched realtime channel state and a `refresh` that reloads now. */
export type CustdChannelResult<T> = CustdChannelState<T> & {
  refresh: () => void;
};

export type UseChannelOptions<T> = {
  /** Loads the latest resource state from the app's own API whenever the channel loads, changes, or polls. */
  load: (signal: AbortSignal) => Promise<T>;
  /** Fetches a short-lived listen-only realtime grant from the app's own API. */
  getGrant: () => Promise<AppRealtimeGrant>;
  /** Realtime WebSocket URL (`wss://.../api/v1/realtime`). Defaults to the provider's hosted app. */
  realtimeUrl?: string;
  /** Custd API base URL; derives `realtimeUrl` when `realtimeUrl` is not set. */
  apiBaseUrl?: string;
  /** Optional Site key for browser hello; defaults to the provider's hosted app Site key. */
  siteKey?: string;
  /** Optional shared `AppPushChannel`. Defaults to the provider's hosted app push channel. */
  pushChannel?: AppPushChannel;
  /** Optional WebSocket factory; pass `null` to stay on polling only. */
  webSocket?: AppWebSocketFactory | null;
  /** Polling interval while push is down or refused. Default 5000ms. */
  pollIntervalMs?: number;
  /** Safety poll interval while push is live. Default 60000ms. */
  safetyPollIntervalMs?: number;
  /** Maximum polling backoff when loads fail. Default 60000ms. */
  maxBackoffMs?: number;
  /** Optional `watchChannel` override, such as `createFakeRealtimeChannel().watchChannel` in tests. */
  watchChannel?: (options: WatchChannelOptions) => AppChannelWatchHandle;
};

const IDLE_STATE: CustdChannelState<never> = { status: CUSTD_CHANNEL_STATUSES.idle };
const LOADING_STATE: CustdChannelState<never> = { status: CUSTD_CHANNEL_STATUSES.loading };

/**
 * Watches an app realtime channel and keeps its data fresh from the app's own API.
 *
 * Exposes `loading`, `live`, `checking`, and `error` states (plus `idle` when `channel` is empty),
 * built on `@haakco/custd-sdk`'s `watchChannel` push + polling fallback engine.
 */
export function useChannel<T>(
  channel: string | null | undefined,
  options: UseChannelOptions<T>,
): CustdChannelResult<T> {
  const hosted = useOptionalCustdHostedApp();
  const normalizedChannel = typeof channel === "string" ? channel.trim() : "";
  const hasExplicitTransport = Boolean(
    options.watchChannel || options.pushChannel || options.realtimeUrl || options.apiBaseUrl,
  );
  const waitingForProvider = !hasExplicitTransport && hosted?.status === CUSTD_HOSTED_APP_LOADING;

  const resolvedApiBaseUrl =
    options.apiBaseUrl ?? (hosted?.status === HOSTED_APP_STATUSES.ready ? hosted.app.discovery.apiBaseUrl : undefined);
  const resolvedSiteKey =
    options.siteKey ?? (hosted?.status === HOSTED_APP_STATUSES.ready ? hosted.app.discovery.browserKey : undefined);
  const resolvedPushChannel =
    options.pushChannel ??
    (options.webSocket === undefined && options.realtimeUrl === undefined && options.apiBaseUrl === undefined
      ? hosted?.status === HOSTED_APP_STATUSES.ready
        ? hosted.app.pushChannel
        : undefined
      : undefined);

  const watchImpl = options.watchChannel ?? defaultWatchChannel;
  const loadRef = useRef(options.load);
  loadRef.current = options.load;
  const getGrantRef = useRef(options.getGrant);
  getGrantRef.current = options.getGrant;

  const handleRef = useRef<AppChannelWatchHandle | null>(null);
  const [state, setState] = useState<CustdChannelState<T>>(() =>
    normalizedChannel === "" ? IDLE_STATE : LOADING_STATE,
  );

  useEffect(() => {
    if (normalizedChannel === "") {
      handleRef.current = null;
      setState(IDLE_STATE);
      return;
    }
    if (waitingForProvider) {
      handleRef.current = null;
      setState(LOADING_STATE);
      return;
    }

    let disposed = false;
    let requestSeq = 0;
    let activeAbort: AbortController | undefined;
    let currentMode: AppChannelWatchMode = APP_CHANNEL_WATCH_MODES.connecting;
    let loaded: { data: T; lastUpdatedAt: Date; revision?: number } | undefined;

    setState(LOADING_STATE);

    const publishLoaded = () => {
      if (!loaded) return;
      const status =
        currentMode === APP_CHANNEL_WATCH_MODES.live ? CUSTD_CHANNEL_STATUSES.live : CUSTD_CHANNEL_STATUSES.checking;
      setState(
        loaded.revision === undefined
          ? { status, data: loaded.data, lastUpdatedAt: loaded.lastUpdatedAt }
          : { status, data: loaded.data, lastUpdatedAt: loaded.lastUpdatedAt, revision: loaded.revision },
      );
    };

    const handle = watchImpl({
      channel: normalizedChannel,
      getGrant: () => getGrantRef.current(),
      realtimeUrl: options.realtimeUrl,
      apiBaseUrl: resolvedApiBaseUrl,
      siteKey: resolvedSiteKey,
      pushChannel: resolvedPushChannel,
      webSocket: options.webSocket,
      pollIntervalMs: options.pollIntervalMs,
      safetyPollIntervalMs: options.safetyPollIntervalMs,
      maxBackoffMs: options.maxBackoffMs,
      onStateChange: (watchState) => {
        if (disposed) return;
        currentMode = watchState.mode;
        if (loaded && watchState.lastRevision !== undefined) {
          loaded = { ...loaded, revision: watchState.lastRevision };
        }
        publishLoaded();
      },
      onChange: async (event) => {
        if (disposed) return;
        activeAbort?.abort();
        const controller = new AbortController();
        activeAbort = controller;
        const seq = ++requestSeq;
        try {
          const data = await loadRef.current(controller.signal);
          if (disposed || seq !== requestSeq) return;
          loaded = {
            data,
            lastUpdatedAt: new Date(),
            revision: event.revision ?? loaded?.revision,
          };
          publishLoaded();
        } catch (err) {
          if (disposed || seq !== requestSeq || controller.signal.aborted) return;
          const error = err instanceof Error ? err : new Error(String(err));
          setState(
            loaded
              ? loaded.revision === undefined
                ? {
                    status: CUSTD_CHANNEL_STATUSES.error,
                    error,
                    data: loaded.data,
                    lastUpdatedAt: loaded.lastUpdatedAt,
                  }
                : {
                    status: CUSTD_CHANNEL_STATUSES.error,
                    error,
                    data: loaded.data,
                    lastUpdatedAt: loaded.lastUpdatedAt,
                    revision: loaded.revision,
                  }
              : { status: CUSTD_CHANNEL_STATUSES.error, error },
          );
          throw error;
        }
      },
    });

    handleRef.current = handle;
    currentMode = handle.getState().mode;

    return () => {
      disposed = true;
      activeAbort?.abort();
      handle.stop();
      if (handleRef.current === handle) handleRef.current = null;
    };
  }, [
    normalizedChannel,
    waitingForProvider,
    watchImpl,
    options.realtimeUrl,
    resolvedApiBaseUrl,
    resolvedSiteKey,
    resolvedPushChannel,
    options.webSocket,
    options.pollIntervalMs,
    options.safetyPollIntervalMs,
    options.maxBackoffMs,
  ]);

  const refresh = useCallback(() => {
    handleRef.current?.refresh();
  }, []);

  return useMemo(() => ({ ...state, refresh }), [state, refresh]);
}

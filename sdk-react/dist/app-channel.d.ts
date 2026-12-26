import { type AppChannelWatchHandle, type AppPushChannel, type AppRealtimeGrant, type AppWebSocketFactory, type WatchChannelOptions } from "@haakco/custd-sdk/browser";
/** Status values returned by `useChannel`. */
export declare const CUSTD_CHANNEL_STATUSES: {
    /** No channel name supplied: nothing is watched. */
    readonly idle: "idle";
    /** Initial load is in flight; no data yet. */
    readonly loading: "loading";
    /** Loaded and receiving pushed realtime updates. */
    readonly live: "live";
    /** Loaded while push is connecting or falling back to periodic polling. */
    readonly checking: "checking";
    /** Load failed; previous `data` is preserved when available and `refresh()` retries. */
    readonly error: "error";
};
export type CustdChannelStatus = (typeof CUSTD_CHANNEL_STATUSES)[keyof typeof CUSTD_CHANNEL_STATUSES];
export type CustdChannelState<T> = {
    status: typeof CUSTD_CHANNEL_STATUSES.idle;
} | {
    status: typeof CUSTD_CHANNEL_STATUSES.loading;
} | {
    status: typeof CUSTD_CHANNEL_STATUSES.live;
    data: T;
    lastUpdatedAt: Date;
    revision?: number;
} | {
    status: typeof CUSTD_CHANNEL_STATUSES.checking;
    data: T;
    lastUpdatedAt: Date;
    revision?: number;
} | {
    status: typeof CUSTD_CHANNEL_STATUSES.error;
    error: Error;
    data?: T;
    lastUpdatedAt?: Date;
    revision?: number;
};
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
    /** How long a load may take before it is aborted, shown as an error and retried. Default 30000ms. */
    loadTimeoutMs?: number;
    /** Optional `watchChannel` override, such as `createFakeRealtimeChannel().watchChannel` in tests. */
    watchChannel?: (options: WatchChannelOptions) => AppChannelWatchHandle;
};
/**
 * Watches an app realtime channel and keeps its data fresh from the app's own API.
 *
 * Exposes `loading`, `live`, `checking`, and `error` states (plus `idle` when `channel` is empty),
 * built on `@haakco/custd-sdk`'s `watchChannel` push + polling fallback engine.
 */
export declare function useChannel<T>(channel: string | null | undefined, options: UseChannelOptions<T>): CustdChannelResult<T>;

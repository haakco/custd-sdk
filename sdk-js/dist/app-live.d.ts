import type { AppRealtimeGrant } from "./admin-app-realtime.js";
import type { AppItemError } from "./app-items.js";
import { AppPushChannel, type AppPushTarget, type AppWebSocketFactory } from "./app-push.js";
import type { AppConditionalRead } from "./request.js";
export declare const APP_LIVE_STATUSES: {
    /** No answer yet. */
    readonly loading: "loading";
    /** The last poll confirmed the data. */
    readonly fresh: "fresh";
    /** The last poll confirmed there is nothing yet, such as no forecast run. */
    readonly empty: "empty";
    /** The data is from an earlier poll; the last one failed and is being retried. */
    readonly stale: "stale";
    /** The last poll got no answer; retried with backoff and as soon as the browser is online. */
    readonly offline: "offline";
    /** Refused (link revoked or expired, key refused), or failing before any data arrived. */
    readonly error: "error";
};
export type AppLiveStatus = (typeof APP_LIVE_STATUSES)[keyof typeof APP_LIVE_STATUSES];
/**
 * A watched read. `lastUpdatedAt` is when the server last confirmed the data, including a 304.
 * Data from an earlier poll is kept through stale, offline and error states.
 */
export type AppLiveState<T> = {
    status: typeof APP_LIVE_STATUSES.loading;
} | {
    status: typeof APP_LIVE_STATUSES.fresh;
    data: T;
    lastUpdatedAt: Date;
} | {
    status: typeof APP_LIVE_STATUSES.empty;
    lastUpdatedAt: Date;
} | {
    status: typeof APP_LIVE_STATUSES.stale;
    data: T;
    lastUpdatedAt: Date;
    error: AppItemError;
} | {
    status: typeof APP_LIVE_STATUSES.offline;
    data?: T;
    lastUpdatedAt?: Date;
    error: AppItemError;
} | {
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
export declare const APP_LIVE_DEFAULT_INTERVAL_MS = 5000;
/** The safety poll interval while pushed changes carry a read. */
export declare const APP_LIVE_PUSHED_INTERVAL_MS = 60000;
/** A conditional read, or an answer that there is nothing to read yet. */
export type AppLiveRead<T> = AppConditionalRead<T> | {
    status: typeof APP_LIVE_STATUSES.empty;
};
type Loader<T> = (etag: string | undefined) => Promise<AppLiveRead<T>>;
/** The pollers of one client, keyed by resource, collection item and link. */
export declare class AppLiveRegistry {
    private readonly push?;
    private readonly pollers;
    /** `push`, when given, carries pushed changes for every read watched with a push target. */
    constructor(push?: AppPushChannel | undefined);
    watch<T>(key: string, token: string, options: AppLiveWatchOptions, load: Loader<T>, pushTarget?: AppPushTarget): AppLiveWatch<T>;
    /** Polls every watched read now, and resubscribes pushed reads whose user token changed. */
    refreshAll(): void;
    /** Polls every watched read of this link now, after a change made through it. */
    refreshToken(token: string): void;
}
/** Delivery mode of a watched realtime channel. */
export declare const APP_CHANNEL_WATCH_MODES: {
    /** Opening or authenticating the push connection. */
    readonly connecting: "connecting";
    /** Push subscription is active; only the slow safety poll runs. */
    readonly live: "live";
    /** Push is down, unavailable, or grant failed; periodic polling is carrying updates. */
    readonly polling: "polling";
};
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
export declare function watchChannel(options: WatchChannelOptions): AppChannelWatchHandle;
export {};

import type { AppRealtimeGrant } from "./admin-app-realtime.js";
/** The part of the browser WebSocket this channel uses. */
export type AppWebSocket = {
    readonly readyState: number;
    onopen: ((event: unknown) => void) | null;
    onmessage: ((event: {
        data: unknown;
    }) => void) | null;
    onclose: ((event: {
        code: number;
    }) => void) | null;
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
    changed: (event: {
        reason: "subscribed" | "pushed";
        revision?: number;
    }) => void;
    /** Push is carrying this channel (true) or not (false); while false the watcher polls on its timer. */
    pushed: (on: boolean) => void;
};
export declare const APP_REALTIME_PATH = "/api/v1/realtime";
export declare class AppPushChannel {
    private readonly url;
    private readonly siteKey;
    private readonly createSocket;
    private readonly random;
    private readonly entries;
    private socket;
    private ready;
    private refused;
    private retries;
    private retryTimer;
    private connectingGrant;
    private nextName;
    constructor(url: string, siteKey: string | undefined, createSocket: AppWebSocketFactory, random?: () => number);
    /** Starts pushing changes for one watched item read; the returned function stops it. */
    watch(target: AppPushTarget, events: AppPushEvents): () => void;
    /**
     * Starts pushing changes for one app realtime channel using a short-lived grant; the returned
     * function stops it and closes the socket when no watches remain.
     */
    watchChannel(target: AppChannelPushTarget, events: AppChannelPushEvents): () => void;
    /**
     * Resubscribes every item read whose signed-in user's token changed since it subscribed, so a
     * sign-in, refresh or sign-out does not leave the server checking a token the page dropped.
     */
    refreshCredentials(): void;
    private unwatch;
    private connect;
    private openSocket;
    private disconnect;
    private receive;
    private receiveItemFrame;
    private receiveChannelFrame;
    private subscribeItem;
    private subscribeChannel;
    private renewChannel;
    private ensureGrant;
    private scheduleRenew;
    private scheduleRenewRetry;
    private scheduleGrantRetry;
    private closed;
    private scheduleReconnect;
    private jitteredDelay;
    private clearRetry;
    private clearRenewTimer;
    private clearGrantRetryTimer;
    private clearChannelTimers;
    private firstChannelEntry;
    private sendFrame;
}
/** The realtime URL for an API origin: the same host, over ws(s). */
export declare function appRealtimeUrl(apiBaseUrl: string): string;
/** The global WebSocket as a factory, or undefined where there is none. */
export declare function globalWebSocketFactory(): AppWebSocketFactory | undefined;

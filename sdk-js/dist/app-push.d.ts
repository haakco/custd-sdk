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
    private readonly createSocket;
    private readonly random;
    private readonly entries;
    private socket;
    private helloEntry;
    private ready;
    private refused;
    private refusedRetries;
    private forceFreshHello;
    private lastSeedName;
    private retries;
    private retryTimer;
    private stableTimer;
    private readyTimer;
    private heartbeatMs;
    private idleTimer;
    private pongTimer;
    private listeningNetwork;
    private maxSubscriptions;
    private attemptTimestamps;
    private rateLimitedUntil;
    private rateLimitRetries;
    private paceTimer;
    private paceFireAt;
    private connectingGrant;
    private nextName;
    private readonly onOffline;
    private readonly onOnline;
    constructor(url: string, createSocket: AppWebSocketFactory, random?: () => number);
    /**
     * Starts pushing changes for one app realtime channel using a short-lived grant; the returned
     * function stops it and closes the socket when no watches remain.
     */
    watchChannel(target: AppChannelPushTarget, events: AppChannelPushEvents): () => void;
    private unwatch;
    private connect;
    private acquireHelloGrant;
    private openSocket;
    private disconnect;
    private receive;
    private receiveChannelFrame;
    /** Subscribes waiting channels while the connection has places and budget; the rest keep polling. */
    private fillPlaces;
    private subscribeChannel;
    private renewChannel;
    private ensureGrant;
    private scheduleRenew;
    private scheduleExpiredGrantRetry;
    private scheduleRenewDelay;
    /** Backs off on rate_limited without closing the socket, dropping active channels, or discarding grants. */
    private handleRateLimited;
    private subscribeBudget;
    private nextAttemptDelayMs;
    private consumeAttemptDelayMs;
    private pruneAttemptTimestamps;
    private schedulePaceRetry;
    private clearPaceTimer;
    private resetRateLimitState;
    private scheduleRenewRetry;
    /** Gives the channel's place to a waiting one and asks for it again, with a new grant, later. */
    private scheduleGrantRetry;
    private scheduleLimitedRetry;
    private schedulePlaceRetry;
    private closed;
    private scheduleReconnect;
    private reconnectDelay;
    private slowRetryDelay;
    /** How long no channel may subscribe; the server closes a connection without subscriptions. */
    private limitedForMs;
    /**
     * Forgets earlier failures only once a subscribed connection has stayed open. A server that
     * accepts a connection and then closes it would otherwise be retried at full speed for ever.
     */
    private startStableTimer;
    private clearStableTimer;
    private clearReadyTimer;
    private armIdlePing;
    private clearHeartbeatTimers;
    private ensureNetworkListeners;
    private removeNetworkListeners;
    private boundedBackoffDelay;
    private jitteredDelay;
    private detachSocketHandlers;
    private invalidateAllGrants;
    private clearRetry;
    private clearRenewTimer;
    private clearGrantRetryTimer;
    private clearChannelTimers;
    private orderedEntries;
    private sendFrame;
}
/** The realtime URL for an API origin: the same host, over ws(s). */
export declare function appRealtimeUrl(apiBaseUrl: string): string;
/** The global WebSocket as a factory, or undefined where there is none. */
export declare function globalWebSocketFactory(): AppWebSocketFactory | undefined;
/** Runs the work and rejects when it throws, fails or takes too long. */
export declare function withinTime<T>(limitMs: number, work: () => T | Promise<T>): Promise<T>;

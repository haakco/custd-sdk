import { type AppChannelWatchHandle, type AppChannelWatchMode, type WatchChannelOptions } from "../app-live.js";
import type { AppWebSocket } from "../app-push.js";
/** Configuration for `createFakeRealtimeChannel`. */
export type FakeRealtimeChannelOptions = {
    /** Initial delivery mode reported to new watches. Default `"live"`. */
    initialMode?: AppChannelWatchMode;
};
/**
 * In-memory realtime channel controller for app and React component tests.
 *
 * Pass `fake.watchChannel` wherever `watchChannel` is accepted (including `useChannel`'s
 * `watchChannel` option), then call `emitChange`, `drop`, `reconnect`, or `setMode` to drive
 * deterministic state transitions with zero WebSockets or timers.
 */
export declare class FakeRealtimeChannel {
    private readonly initialMode;
    private readonly watches;
    constructor(options?: FakeRealtimeChannelOptions);
    /** Bound `watchChannel` replacement for production code and `useChannel`. */
    readonly watchChannel: (options: WatchChannelOptions) => AppChannelWatchHandle;
    /** Simulates a pushed `channel.changed` frame for every active watcher of `channel`. */
    emitChange(channel: string, revision?: number): Promise<void>;
    /** Updates delivery mode for active watchers of `channel` (or all channels when omitted). */
    setMode(mode: AppChannelWatchMode, channel?: string): void;
    /** Simulates push dropping to polling fallback and triggers a fallback poll. */
    drop(channel?: string): Promise<void>;
    /** Simulates push reconnecting and resubscribing with an optional latest revision. */
    reconnect(channel?: string, revision?: number): Promise<void>;
    /** Names of channels currently being watched (deduplicated). */
    watchedChannels(): string[];
    /** Number of active watchers, optionally filtered to one channel. */
    watchCount(channel?: string): number;
    private matching;
    private invokeChange;
}
/** Creates an in-memory realtime channel fake for tests. */
export declare function createFakeRealtimeChannel(options?: FakeRealtimeChannelOptions): FakeRealtimeChannel;
/** A minimal WebSocket test double for frame-level push protocol tests. */
export declare class FakeWebSocket implements AppWebSocket {
    readonly url: string;
    readyState: number;
    onopen: ((event: unknown) => void) | null;
    onmessage: ((event: {
        data: unknown;
    }) => void) | null;
    onclose: ((event: {
        code: number;
    }) => void) | null;
    onerror: ((event: unknown) => void) | null;
    readonly sent: Record<string, unknown>[];
    closeCode?: number;
    closeReason?: string;
    constructor(url: string);
    send(data: string): void;
    close(code?: number, reason?: string): void;
    open(): void;
    receive(frame: Record<string, unknown>): void;
    drop(code: number): void;
}

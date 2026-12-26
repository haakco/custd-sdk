// In-memory test doubles for app realtime channels so apps can test pushed updates,
// fallback to polling, reconnects, and cleanup without opening a real WebSocket.
import { APP_CHANNEL_WATCH_MODES, } from "../app-live.js";
/**
 * In-memory realtime channel controller for app and React component tests.
 *
 * Pass `fake.watchChannel` wherever `watchChannel` is accepted (including `useChannel`'s
 * `watchChannel` option), then call `emitChange`, `drop`, `reconnect`, or `setMode` to drive
 * deterministic state transitions with zero WebSockets or timers.
 */
export class FakeRealtimeChannel {
    constructor(options = {}) {
        this.watches = new Set();
        /** Bound `watchChannel` replacement for production code and `useChannel`. */
        this.watchChannel = (options) => {
            const entry = {
                channel: options.channel,
                mode: this.initialMode,
                stopped: false,
                onChange: options.onChange,
                onStateChange: options.onStateChange,
            };
            this.watches.add(entry);
            const getState = () => entry.lastRevision === undefined ? { mode: entry.mode } : { mode: entry.mode, lastRevision: entry.lastRevision };
            entry.onStateChange?.(getState());
            const initialReason = entry.mode === APP_CHANNEL_WATCH_MODES.live ? "subscribed" : "poll";
            void this.invokeChange(entry, initialReason);
            return {
                stop: () => {
                    if (entry.stopped)
                        return;
                    entry.stopped = true;
                    this.watches.delete(entry);
                },
                refresh: () => {
                    if (entry.stopped)
                        return;
                    void this.invokeChange(entry, "refresh", entry.lastRevision);
                },
                getState,
            };
        };
        this.initialMode = options.initialMode ?? APP_CHANNEL_WATCH_MODES.live;
    }
    /** Simulates a pushed `channel.changed` frame for every active watcher of `channel`. */
    async emitChange(channel, revision) {
        const targets = this.matching(channel);
        await Promise.all(targets.map((entry) => {
            if (revision !== undefined) {
                entry.lastRevision = entry.lastRevision === undefined ? revision : Math.max(entry.lastRevision, revision);
            }
            return this.invokeChange(entry, "pushed", revision);
        }));
    }
    /** Updates delivery mode for active watchers of `channel` (or all channels when omitted). */
    setMode(mode, channel) {
        for (const entry of this.matching(channel)) {
            if (entry.mode === mode)
                continue;
            entry.mode = mode;
            entry.onStateChange?.(entry.lastRevision === undefined
                ? { mode: entry.mode }
                : { mode: entry.mode, lastRevision: entry.lastRevision });
        }
    }
    /** Simulates push dropping to polling fallback and triggers a fallback poll. */
    async drop(channel) {
        const targets = this.matching(channel);
        this.setMode(APP_CHANNEL_WATCH_MODES.polling, channel);
        await Promise.all(targets.map((entry) => this.invokeChange(entry, "poll", entry.lastRevision)));
    }
    /** Simulates push reconnecting and resubscribing with an optional latest revision. */
    async reconnect(channel, revision) {
        const targets = this.matching(channel);
        for (const entry of targets) {
            if (revision !== undefined) {
                entry.lastRevision = entry.lastRevision === undefined ? revision : Math.max(entry.lastRevision, revision);
            }
        }
        this.setMode(APP_CHANNEL_WATCH_MODES.live, channel);
        await Promise.all(targets.map((entry) => this.invokeChange(entry, "subscribed", revision)));
    }
    /** Names of channels currently being watched (deduplicated). */
    watchedChannels() {
        return [...new Set([...this.watches].map((entry) => entry.channel))];
    }
    /** Number of active watchers, optionally filtered to one channel. */
    watchCount(channel) {
        return this.matching(channel).length;
    }
    matching(channel) {
        return [...this.watches].filter((entry) => !entry.stopped && (channel === undefined || entry.channel === channel));
    }
    async invokeChange(entry, reason, revision) {
        if (entry.stopped)
            return;
        try {
            await entry.onChange(revision === undefined ? { channel: entry.channel, reason } : { channel: entry.channel, reason, revision });
        }
        catch {
            // Errors are handled by the watcher's caller (e.g. `useChannel`); never reject tests unexpectedly.
        }
    }
}
/** Creates an in-memory realtime channel fake for tests. */
export function createFakeRealtimeChannel(options) {
    return new FakeRealtimeChannel(options);
}
/** A minimal WebSocket test double for frame-level push protocol tests. */
export class FakeWebSocket {
    constructor(url) {
        this.url = url;
        this.readyState = 0;
        this.onopen = null;
        this.onmessage = null;
        this.onclose = null;
        this.onerror = null;
        this.sent = [];
    }
    send(data) {
        const frame = JSON.parse(data);
        this.sent.push(frame);
        if (frame.type === "hello") {
            const validAppGrant = frame.mode === "app" &&
                typeof frame.grant === "string" &&
                frame.grant.trim() !== "" &&
                frame.siteKey === undefined;
            if (!validAppGrant) {
                this.closeCode = 1008;
                this.closeReason = "hello refused";
                this.readyState = 3;
                this.onclose?.({ code: 1008 });
            }
        }
    }
    close(code, reason) {
        this.readyState = 3;
        this.closeCode = code;
        this.closeReason = reason;
    }
    open() {
        this.readyState = 1;
        this.onopen?.({});
    }
    receive(frame) {
        this.onmessage?.({ data: JSON.stringify(frame) });
    }
    drop(code) {
        this.readyState = 3;
        this.onclose?.({ code });
    }
}

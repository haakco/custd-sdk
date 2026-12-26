// In-memory test doubles for app realtime channels so apps can test pushed updates,
// fallback to polling, reconnects, and cleanup without opening a real WebSocket.

import {
  APP_CHANNEL_WATCH_MODES,
  type AppChannelChangeEvent,
  type AppChannelChangeReason,
  type AppChannelWatchHandle,
  type AppChannelWatchMode,
  type AppChannelWatchState,
  type WatchChannelOptions,
} from "../app-live.js";
import type { AppWebSocket } from "../app-push.js";

/** Configuration for `createFakeRealtimeChannel`. */
export type FakeRealtimeChannelOptions = {
  /** Initial delivery mode reported to new watches. Default `"live"`. */
  initialMode?: AppChannelWatchMode;
};

type FakeWatchEntry = {
  channel: string;
  mode: AppChannelWatchMode;
  lastRevision?: number;
  stopped: boolean;
  onChange: (event: AppChannelChangeEvent) => void | Promise<void>;
  onStateChange?: (state: AppChannelWatchState) => void;
};

/**
 * In-memory realtime channel controller for app and React component tests.
 *
 * Pass `fake.watchChannel` wherever `watchChannel` is accepted (including `useChannel`'s
 * `watchChannel` option), then call `emitChange`, `drop`, `reconnect`, or `setMode` to drive
 * deterministic state transitions with zero WebSockets or timers.
 */
export class FakeRealtimeChannel {
  private readonly initialMode: AppChannelWatchMode;
  private readonly watches = new Set<FakeWatchEntry>();

  constructor(options: FakeRealtimeChannelOptions = {}) {
    this.initialMode = options.initialMode ?? APP_CHANNEL_WATCH_MODES.live;
  }

  /** Bound `watchChannel` replacement for production code and `useChannel`. */
  readonly watchChannel = (options: WatchChannelOptions): AppChannelWatchHandle => {
    const entry: FakeWatchEntry = {
      channel: options.channel,
      mode: this.initialMode,
      stopped: false,
      onChange: options.onChange,
      onStateChange: options.onStateChange,
    };
    this.watches.add(entry);

    const getState = (): AppChannelWatchState =>
      entry.lastRevision === undefined ? { mode: entry.mode } : { mode: entry.mode, lastRevision: entry.lastRevision };

    entry.onStateChange?.(getState());
    const initialReason: AppChannelChangeReason = entry.mode === APP_CHANNEL_WATCH_MODES.live ? "subscribed" : "poll";
    void this.invokeChange(entry, initialReason);

    return {
      stop: () => {
        if (entry.stopped) return;
        entry.stopped = true;
        this.watches.delete(entry);
      },
      refresh: () => {
        if (entry.stopped) return;
        void this.invokeChange(entry, "refresh", entry.lastRevision);
      },
      getState,
    };
  };

  /** Simulates a pushed `channel.changed` frame for every active watcher of `channel`. */
  async emitChange(channel: string, revision?: number): Promise<void> {
    const targets = this.matching(channel);
    await Promise.all(
      targets.map((entry) => {
        if (revision !== undefined) {
          entry.lastRevision = entry.lastRevision === undefined ? revision : Math.max(entry.lastRevision, revision);
        }
        return this.invokeChange(entry, "pushed", revision);
      }),
    );
  }

  /** Updates delivery mode for active watchers of `channel` (or all channels when omitted). */
  setMode(mode: AppChannelWatchMode, channel?: string): void {
    for (const entry of this.matching(channel)) {
      if (entry.mode === mode) continue;
      entry.mode = mode;
      entry.onStateChange?.(
        entry.lastRevision === undefined
          ? { mode: entry.mode }
          : { mode: entry.mode, lastRevision: entry.lastRevision },
      );
    }
  }

  /** Simulates push dropping to polling fallback and triggers a fallback poll. */
  async drop(channel?: string): Promise<void> {
    const targets = this.matching(channel);
    this.setMode(APP_CHANNEL_WATCH_MODES.polling, channel);
    await Promise.all(targets.map((entry) => this.invokeChange(entry, "poll", entry.lastRevision)));
  }

  /** Simulates push reconnecting and resubscribing with an optional latest revision. */
  async reconnect(channel?: string, revision?: number): Promise<void> {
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
  watchedChannels(): string[] {
    return [...new Set([...this.watches].map((entry) => entry.channel))];
  }

  /** Number of active watchers, optionally filtered to one channel. */
  watchCount(channel?: string): number {
    return this.matching(channel).length;
  }

  private matching(channel?: string): FakeWatchEntry[] {
    return [...this.watches].filter((entry) => !entry.stopped && (channel === undefined || entry.channel === channel));
  }

  private async invokeChange(entry: FakeWatchEntry, reason: AppChannelChangeReason, revision?: number): Promise<void> {
    if (entry.stopped) return;
    try {
      await entry.onChange(
        revision === undefined ? { channel: entry.channel, reason } : { channel: entry.channel, reason, revision },
      );
    } catch {
      // Errors are handled by the watcher's caller (e.g. `useChannel`); never reject tests unexpectedly.
    }
  }
}

/** Creates an in-memory realtime channel fake for tests. */
export function createFakeRealtimeChannel(options?: FakeRealtimeChannelOptions): FakeRealtimeChannel {
  return new FakeRealtimeChannel(options);
}

/** A minimal WebSocket test double for frame-level push protocol tests. */
export class FakeWebSocket implements AppWebSocket {
  readyState = 0;
  onopen: ((event: unknown) => void) | null = null;
  onmessage: ((event: { data: unknown }) => void) | null = null;
  onclose: ((event: { code: number }) => void) | null = null;
  onerror: ((event: unknown) => void) | null = null;
  readonly sent: Record<string, unknown>[] = [];
  closeCode?: number;
  closeReason?: string;

  constructor(readonly url: string) {}

  send(data: string): void {
    const frame = JSON.parse(data) as Record<string, unknown>;
    this.sent.push(frame);
    if (frame.type === "hello") {
      const validAppGrant =
        frame.mode === "app" &&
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

  close(code?: number, reason?: string): void {
    this.readyState = 3;
    this.closeCode = code;
    this.closeReason = reason;
  }

  open(): void {
    this.readyState = 1;
    this.onopen?.({});
  }

  receive(frame: Record<string, unknown>): void {
    this.onmessage?.({ data: JSON.stringify(frame) });
  }

  drop(code: number): void {
    this.readyState = 3;
    this.onclose?.({ code });
  }
}

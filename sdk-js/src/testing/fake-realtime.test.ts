import { describe, expect, it, vi } from "vitest";
import { APP_CHANNEL_WATCH_MODES, type AppChannelChangeEvent, type AppChannelWatchState } from "../app-live";
import { createFakeRealtimeChannel, FakeWebSocket } from "./fake-realtime";

describe("FakeRealtimeChannel", () => {
  it("drives pushed changes, fallback drops, reconnects, and cleanup without a WebSocket", async () => {
    const realtime = createFakeRealtimeChannel();
    const events: AppChannelChangeEvent[] = [];
    const states: AppChannelWatchState[] = [];

    const handle = realtime.watchChannel({
      channel: "run.42",
      getGrant: async () => ({ token: "unused", expiresAt: "2026-12-15T18:00:00Z" }),
      onChange: (event) => {
        events.push(event);
      },
      onStateChange: (state) => {
        states.push(state);
      },
    });

    expect(realtime.watchedChannels()).toEqual(["run.42"]);
    expect(realtime.watchCount("run.42")).toBe(1);
    expect(handle.getState()).toEqual({ mode: APP_CHANNEL_WATCH_MODES.live });
    expect(events[0]).toEqual({ channel: "run.42", reason: "subscribed" });

    await realtime.emitChange("run.42", 2);
    expect(events[events.length - 1]).toEqual({ channel: "run.42", reason: "pushed", revision: 2 });
    expect(handle.getState()).toEqual({ mode: APP_CHANNEL_WATCH_MODES.live, lastRevision: 2 });

    await realtime.drop("run.42");
    expect(handle.getState()).toEqual({ mode: APP_CHANNEL_WATCH_MODES.polling, lastRevision: 2 });
    expect(events[events.length - 1]).toEqual({ channel: "run.42", reason: "poll", revision: 2 });

    await realtime.reconnect("run.42", 3);
    expect(handle.getState()).toEqual({ mode: APP_CHANNEL_WATCH_MODES.live, lastRevision: 3 });
    expect(events[events.length - 1]).toEqual({ channel: "run.42", reason: "subscribed", revision: 3 });
    expect(states.map((s) => s.mode)).toEqual(["live", "polling", "live"]);

    handle.stop();
    expect(realtime.watchCount()).toBe(0);
    expect(realtime.watchedChannels()).toEqual([]);
  });
});

describe("FakeWebSocket hello validation", () => {
  it("accepts a mode: app hello carrying a grant", () => {
    const socket = new FakeWebSocket("wss://api.custd.com/api/v1/realtime");
    const onClose = vi.fn();
    socket.onclose = onClose;
    socket.open();
    socket.send(JSON.stringify({ type: "hello", mode: "app", grant: "v1.valid" }));

    expect(socket.readyState).toBe(1);
    expect(socket.closeCode).toBeUndefined();
    expect(onClose).not.toHaveBeenCalled();
  });

  it("refuses a siteKey-only or grantless hello with close code 1008", () => {
    for (const badHello of [
      { type: "hello", mode: "app", siteKey: "site_pk_legacy" },
      { type: "hello", mode: "app", grant: "v1.token", siteKey: "site_pk_legacy" },
      { type: "hello", mode: "app" },
      { type: "hello", mode: "app", grant: "   " },
    ]) {
      const socket = new FakeWebSocket("wss://api.custd.com/api/v1/realtime");
      const onClose = vi.fn();
      socket.onclose = onClose;
      socket.open();
      socket.send(JSON.stringify(badHello));

      expect(socket.readyState).toBe(3);
      expect(socket.closeCode).toBe(1008);
      expect(socket.closeReason).toBe("hello refused");
      expect(onClose).toHaveBeenCalledWith({ code: 1008 });
    }
  });
});

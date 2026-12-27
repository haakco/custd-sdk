import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AppRealtimeGrant } from "./admin-app-realtime";
import {
  APP_CHANNEL_WATCH_MODES,
  type AppChannelChangeEvent,
  type AppChannelWatchState,
  watchChannel,
} from "./app-live";
import { AppPushChannel } from "./app-push";
import { FakeWebSocket } from "./testing/fake-realtime";

const API = "https://api.custd.com";

function makeGrant(token: string, ttlMs: number): AppRealtimeGrant {
  return {
    token,
    expiresAt: new Date(Date.now() + ttlMs).toISOString(),
  };
}

describe("watchChannel and grant-backed AppPushChannel", () => {
  let sockets: FakeWebSocket[];

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-15T18:00:00Z"));
    vi.stubGlobal("document", Object.assign(new EventTarget(), { hidden: false }));
    sockets = [];
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  const webSocketFactory = (url: string) => {
    const socket = new FakeWebSocket(url);
    const baseSend = socket.send.bind(socket);
    socket.send = (data: string) => {
      baseSend(data);
      const parsed = JSON.parse(data) as { type?: unknown };
      if (parsed.type === "ping" && socket.readyState === 1) socket.receive({ type: "pong" });
    };
    sockets.push(socket);
    return socket;
  };

  async function handshakeNewest(revision?: number): Promise<FakeWebSocket> {
    await vi.advanceTimersByTimeAsync(0);
    const socket = sockets[sockets.length - 1] as FakeWebSocket;
    socket.open();
    socket.receive({ type: "ready", mode: "app", heartbeatSeconds: 25 });
    await vi.advanceTimersByTimeAsync(0);
    const subscribe = [...socket.sent].reverse().find((frame) => frame.type === "subscribe") as Record<string, unknown>;
    socket.receive({
      type: "subscribed",
      subscription: subscribe.subscription,
      ...(revision === undefined ? {} : { revision }),
    });
    await vi.advanceTimersByTimeAsync(0);
    return socket;
  }

  it("uses grant-based hello, calls getGrant once per lifetime, renews at ~80%, and replaces the fast poll timer", async () => {
    let grantSeq = 0;
    const getGrant = vi.fn(async () => {
      grantSeq += 1;
      return makeGrant(`v1.grant-${grantSeq}`, 100_000);
    });
    const events: AppChannelChangeEvent[] = [];
    const states: AppChannelWatchState[] = [];

    const handle = watchChannel({
      channel: "run.42",
      apiBaseUrl: API,
      webSocket: webSocketFactory,
      getGrant,
      onChange: (event) => {
        events.push(event);
      },
      onStateChange: (state) => {
        states.push(state);
      },
      random: () => 0.5,
    });

    const socket = await handshakeNewest(10);
    expect(socket.url).toBe("wss://api.custd.com/api/v1/realtime");
    expect(socket.sent[0]).toEqual({ type: "hello", mode: "app", grant: "v1.grant-1" });
    expect(socket.sent[1]).toEqual({
      type: "subscribe",
      subscription: "c1",
      channel: "run.42",
      grant: "v1.grant-1",
    });
    // Grant fetched ONCE for both hello + subscribe.
    expect(getGrant).toHaveBeenCalledTimes(1);
    expect(handle.getState()).toEqual({ mode: APP_CHANNEL_WATCH_MODES.live, lastRevision: 10 });
    expect(states[states.length - 1]).toMatchObject({ mode: APP_CHANNEL_WATCH_MODES.live });

    const callsAfterSubscribe = events.length;
    // Fast 5s polling timer is replaced by push; nothing polls during 30s idle.
    await vi.advanceTimersByTimeAsync(30_000);
    expect(events.length).toBe(callsAfterSubscribe);

    // 60s safety poll still runs while pushed.
    await vi.advanceTimersByTimeAsync(30_000);
    expect(events.length).toBe(callsAfterSubscribe + 1);
    expect(events[events.length - 1]).toEqual({ channel: "run.42", reason: "safety_poll", revision: 10 });

    // Pushed channel.changed delivers immediately; duplicate revision is ignored.
    socket.receive({ type: "channel.changed", subscription: "c1", channel: "run.42", revision: 11 });
    await vi.advanceTimersByTimeAsync(0);
    expect(events[events.length - 1]).toEqual({ channel: "run.42", reason: "pushed", revision: 11 });
    const countAt11 = events.length;
    socket.receive({ type: "channel.changed", subscription: "c1", channel: "run.42", revision: 11 });
    await vi.advanceTimersByTimeAsync(0);
    expect(events.length).toBe(countAt11);

    // At 80% of 100s TTL (80_000ms total elapsed; already at 60_000ms -> advance 20_000ms), renew fires.
    await vi.advanceTimersByTimeAsync(19_999);
    expect(getGrant).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(getGrant).toHaveBeenCalledTimes(2);
    expect(socket.sent[socket.sent.length - 1]).toEqual({
      type: "renew",
      grant: "v1.grant-2",
    });

    handle.stop();
    expect(socket.sent[socket.sent.length - 1]).toEqual({ type: "unsubscribe", subscription: "c1" });
    expect(socket.readyState).toBe(3);
    expect(socket.closeCode).toBe(1000);
  });

  it("emits only realtime-api protocol_client.go wire frames and never sends siteKey", async () => {
    let seq = 0;
    const getGrant = vi.fn(async () => {
      seq += 1;
      return makeGrant(`v1.wire-${seq}`, 100_000);
    });
    const handle = watchChannel({
      channel: "run.99",
      apiBaseUrl: API,
      webSocket: webSocketFactory,
      getGrant,
      onChange: () => {},
      random: () => 0.5,
    });

    const socket = await handshakeNewest(1);
    await vi.advanceTimersByTimeAsync(80_000);
    handle.stop();

    const lifecycle = socket.sent.filter((frame) => frame.type !== "ping");
    expect(lifecycle).toEqual([
      { type: "hello", mode: "app", grant: "v1.wire-1" },
      { type: "subscribe", subscription: "c1", channel: "run.99", grant: "v1.wire-1" },
      { type: "renew", grant: "v1.wire-2" },
      { type: "unsubscribe", subscription: "c1" },
    ]);
    for (const frame of socket.sent) {
      expect("siteKey" in frame).toBe(false);
    }
    expect(Object.keys(lifecycle[0] ?? {}).sort()).toEqual(["grant", "mode", "type"]);
    expect(Object.keys(lifecycle[1] ?? {}).sort()).toEqual(["channel", "grant", "subscription", "type"]);
    expect(Object.keys(lifecycle[2] ?? {}).sort()).toEqual(["grant", "type"]);
    expect(Object.keys(lifecycle[3] ?? {}).sort()).toEqual(["subscription", "type"]);
  });

  it("falls back to polling while the socket is down and resubscribes with jittered backoff after reconnect", async () => {
    const getGrant = vi.fn(async () => makeGrant("v1.steady", 300_000));
    const events: AppChannelChangeEvent[] = [];
    const handle = watchChannel({
      channel: "run.42",
      apiBaseUrl: API,
      webSocket: webSocketFactory,
      getGrant,
      onChange: (event) => {
        events.push(event);
      },
      random: () => 0.5,
    });

    const firstSocket = await handshakeNewest(5);
    const beforeDrop = events.length;

    // Socket drops -> immediately switches to polling and runs fallback poll.
    firstSocket.drop(1006);
    await vi.advanceTimersByTimeAsync(0);
    expect(handle.getState().mode).toBe(APP_CHANNEL_WATCH_MODES.polling);
    expect(events.length).toBe(beforeDrop + 1);

    // Reconnect waits jittered backoff (0.5 * 1000ms = 500ms).
    await vi.advanceTimersByTimeAsync(499);
    expect(sockets).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(sockets).toHaveLength(2);

    // While new socket hasn't finished handshake yet, 5s polling continues.
    await vi.advanceTimersByTimeAsync(4500);
    expect(events.length).toBe(beforeDrop + 2);

    // Second socket connects -> resubscribes and switches back to live push.
    const secondSocket = await handshakeNewest(6);
    expect(secondSocket.sent.filter((f) => f.type === "subscribe")).toHaveLength(1);
    expect(handle.getState()).toEqual({ mode: APP_CHANNEL_WATCH_MODES.live, lastRevision: 6 });

    // Once back on push, fast 5s polling stops again.
    const afterReconnect = events.length;
    await vi.advanceTimersByTimeAsync(30_000);
    expect(events.length).toBe(afterReconnect);
    handle.stop();
  });

  it("stays on polling when getGrant fails, retries with backoff, and upgrades to push when getGrant recovers", async () => {
    let attempts = 0;
    const getGrant = vi.fn(async () => {
      attempts += 1;
      if (attempts <= 2) throw new Error("backend busy");
      return makeGrant("v1.recovered", 300_000);
    });
    const events: AppChannelChangeEvent[] = [];
    const handle = watchChannel({
      channel: "run.42",
      apiBaseUrl: API,
      webSocket: webSocketFactory,
      getGrant,
      onChange: (event) => {
        events.push(event);
      },
      random: () => 0.5,
    });

    await vi.advanceTimersByTimeAsync(0);
    expect(getGrant).toHaveBeenCalledTimes(1);
    expect(sockets).toHaveLength(0);
    expect(handle.getState().mode).toBe(APP_CHANNEL_WATCH_MODES.polling);
    const initialPolls = events.length;

    // First grant retry at 500ms (still fails); second at +1000ms (succeeds!).
    await vi.advanceTimersByTimeAsync(500);
    expect(getGrant).toHaveBeenCalledTimes(2);
    expect(sockets).toHaveLength(0);

    // Meanwhile polling continues on its 5s cadence if still down; let's check grant recovery at +1000ms.
    await vi.advanceTimersByTimeAsync(1000);
    expect(getGrant).toHaveBeenCalledTimes(3);
    expect(sockets).toHaveLength(1);

    await handshakeNewest(9);
    expect(handle.getState()).toEqual({ mode: APP_CHANNEL_WATCH_MODES.live, lastRevision: 9 });
    expect(events.length).toBeGreaterThan(initialPolls);
    handle.stop();
  });

  it("fetches a fresh grant and resubscribes on grant_expired", async () => {
    let seq = 0;
    const getGrant = vi.fn(async () => {
      seq += 1;
      return makeGrant(`v1.g${seq}`, 300_000);
    });
    const handle = watchChannel({
      channel: "run.42",
      apiBaseUrl: API,
      webSocket: webSocketFactory,
      getGrant,
      onChange: () => {},
      random: () => 0.5,
    });

    const socket = await handshakeNewest(1);
    expect(getGrant).toHaveBeenCalledTimes(1);

    socket.receive({ type: "refused", subscription: "c1", code: "grant_expired" });
    await vi.advanceTimersByTimeAsync(0);
    expect(getGrant).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1000);
    expect(getGrant).toHaveBeenCalledTimes(2);
    const subscribes = socket.sent.filter((frame) => frame.type === "subscribe");
    expect(subscribes).toHaveLength(2);
    expect(subscribes[1]).toEqual({
      type: "subscribe",
      subscription: "c1",
      channel: "run.42",
      grant: "v1.g2",
    });

    socket.receive({ type: "subscribed", subscription: "c1", revision: 2 });
    await vi.advanceTimersByTimeAsync(0);
    expect(handle.getState()).toEqual({ mode: APP_CHANNEL_WATCH_MODES.live, lastRevision: 2 });
    handle.stop();
  });

  it("closes a shared socket only when the last watch stops", async () => {
    const pushChannel = new AppPushChannel("wss://api.custd.com/api/v1/realtime", webSocketFactory, () => 0.5);
    const first = watchChannel({
      channel: "run.1",
      pushChannel,
      getGrant: async () => makeGrant("v1.r1", 300_000),
      onChange: () => {},
    });
    const socket = await handshakeNewest(1);

    const second = watchChannel({
      channel: "run.2",
      pushChannel,
      getGrant: async () => makeGrant("v1.r2", 300_000),
      onChange: () => {},
    });
    await vi.advanceTimersByTimeAsync(0);
    socket.receive({ type: "subscribed", subscription: "c2", revision: 1 });
    await vi.advanceTimersByTimeAsync(0);

    first.stop();
    expect(socket.readyState).toBe(1);
    expect(socket.sent[socket.sent.length - 1]).toEqual({ type: "unsubscribe", subscription: "c1" });

    second.stop();
    expect(socket.sent[socket.sent.length - 1]).toEqual({ type: "unsubscribe", subscription: "c2" });
    expect(socket.readyState).toBe(3);
    expect(socket.closeCode).toBe(1000);
  });

  it("retries a failed load soon while push is live", async () => {
    let failing = false;
    const onChange = vi.fn(async () => {
      if (failing) throw new Error("bad gateway");
    });
    const handle = watchChannel({
      channel: "run.42",
      apiBaseUrl: API,
      webSocket: webSocketFactory,
      getGrant: async () => makeGrant("v1.grant", 3_600_000),
      onChange,
    });
    const socket = await handshakeNewest(1);
    failing = true;
    socket.receive({ type: "channel.changed", subscription: "c1", channel: "run.42", revision: 2 });
    await vi.advanceTimersByTimeAsync(0);
    failing = false;
    onChange.mockClear();
    await vi.advanceTimersByTimeAsync(10_000);
    expect(onChange).toHaveBeenCalledTimes(1);
    // Loaded again: back to the slow safety poll.
    await vi.advanceTimersByTimeAsync(59_000);
    expect(onChange).toHaveBeenCalledTimes(1);
    handle.stop();
  });

  it("gives up on a load that never settles and loads again", async () => {
    const signals: (AbortSignal | undefined)[] = [];
    const handle = watchChannel({
      channel: "run.42",
      webSocket: null,
      loadTimeoutMs: 20_000,
      getGrant: async () => makeGrant("v1.grant", 60_000),
      onChange: (_event, signal) => {
        signals.push(signal);
        return signals.length === 1 ? new Promise<void>(() => undefined) : undefined;
      },
    });
    await vi.advanceTimersByTimeAsync(19_999);
    expect(signals.map((signal) => signal?.aborted)).toEqual([false]);
    await vi.advanceTimersByTimeAsync(10_001);
    expect(signals.map((signal) => signal?.aborted)).toEqual([true, false]);
    handle.stop();
  });
});

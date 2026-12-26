import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AppRealtimeGrant } from "./admin-app-realtime";
import { AppPushChannel } from "./app-push";
import { FakeWebSocket } from "./testing/fake-realtime";

function makeGrant(token: string, ttlMs: number): AppRealtimeGrant {
  return {
    token,
    expiresAt: new Date(Date.now() + ttlMs).toISOString(),
  };
}

describe("AppPushChannel", () => {
  let sockets: FakeWebSocket[];

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-15T18:00:00Z"));
    sockets = [];
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  function createChannel(random = () => 0.5) {
    return new AppPushChannel(
      "wss://api.custd.com/api/v1/realtime",
      (url) => {
        const socket = new FakeWebSocket(url);
        sockets.push(socket);
        return socket;
      },
      random,
    );
  }

  async function handshake(socket: FakeWebSocket, revision = 1): Promise<Record<string, unknown>> {
    socket.open();
    socket.receive({ type: "ready", mode: "app", heartbeatSeconds: 25 });
    await vi.advanceTimersByTimeAsync(0);
    const subscribe = socket.sent.find((frame) => frame.type === "subscribe") as Record<string, unknown>;
    socket.receive({ type: "subscribed", subscription: subscribe.subscription, channel: subscribe.channel, revision });
    await vi.advanceTimersByTimeAsync(0);
    return subscribe;
  }

  it("sends grant hello, subscribe, renew without subscription, and unsubscribe frames", async () => {
    let seq = 0;
    const getGrant = vi.fn(async () => {
      seq += 1;
      return makeGrant(`v1.grant-${seq}`, 100_000);
    });
    const channel = createChannel();
    const changed = vi.fn();
    const pushed = vi.fn();
    const stop = channel.watchChannel({ channel: "run.42", getGrant }, { changed, pushed });

    await vi.advanceTimersByTimeAsync(0);
    const socket = sockets[0] as FakeWebSocket;
    expect(socket.url).toBe("wss://api.custd.com/api/v1/realtime");
    const subscribe = await handshake(socket, 1);
    expect(socket.sent[0]).toEqual({ type: "hello", mode: "app", grant: "v1.grant-1" });
    expect("siteKey" in socket.sent[0]).toBe(false);
    expect(subscribe).toEqual({
      type: "subscribe",
      subscription: "c1",
      channel: "run.42",
      grant: "v1.grant-1",
    });
    expect(pushed).toHaveBeenLastCalledWith(true);
    expect(changed).toHaveBeenCalledWith({ reason: "subscribed", revision: 1 });

    socket.receive({ type: "channel.changed", subscription: "c1", channel: "run.42", revision: 2 });
    expect(changed).toHaveBeenLastCalledWith({ reason: "pushed", revision: 2 });

    await vi.advanceTimersByTimeAsync(80_000);
    expect(socket.sent[socket.sent.length - 1]).toEqual({
      type: "renew",
      grant: "v1.grant-2",
    });
    expect("subscription" in socket.sent[socket.sent.length - 1]).toBe(false);

    stop();
    expect(socket.sent[socket.sent.length - 1]).toEqual({ type: "unsubscribe", subscription: "c1" });
    expect(socket.readyState).toBe(3);
  });

  it("stops reconnecting when the server refuses push", async () => {
    const channel = createChannel();
    const pushed = vi.fn();
    const stop = channel.watchChannel(
      { channel: "run.42", getGrant: async () => makeGrant("v1.bad", 60_000) },
      { changed: () => {}, pushed },
    );
    await vi.advanceTimersByTimeAsync(0);
    const socket = sockets[0] as FakeWebSocket;
    socket.open();
    socket.drop(1008);
    expect(pushed).toHaveBeenLastCalledWith(false);
    await vi.advanceTimersByTimeAsync(120_000);
    expect(sockets).toHaveLength(1);
    stop();
  });

  it("waits a random part of the capped backoff before each reconnect", async () => {
    const channel = createChannel();
    const stop = channel.watchChannel(
      { channel: "run.42", getGrant: async () => makeGrant("v1.steady", 300_000) },
      { changed: () => {}, pushed: () => {} },
    );
    await vi.advanceTimersByTimeAsync(0);
    (sockets[0] as FakeWebSocket).drop(1006);
    await vi.advanceTimersByTimeAsync(499);
    expect(sockets).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(sockets).toHaveLength(2);
    (sockets[1] as FakeWebSocket).drop(1006);
    await vi.advanceTimersByTimeAsync(999);
    expect(sockets).toHaveLength(2);
    await vi.advanceTimersByTimeAsync(1);
    expect(sockets).toHaveLength(3);
    stop();
  });
});

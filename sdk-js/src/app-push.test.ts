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

  it("retries bounded times with fresh grants on 1008 before giving up, and resets after ready", async () => {
    let seq = 0;
    const getGrant = vi.fn(async () => {
      seq += 1;
      return makeGrant(`v1.grant-${seq}`, 60_000);
    });
    const channel = createChannel();
    const pushed = vi.fn();
    const stop = channel.watchChannel({ channel: "run.42", getGrant }, { changed: () => {}, pushed });
    await vi.advanceTimersByTimeAsync(0);
    expect(sockets).toHaveLength(1);
    expect(getGrant).toHaveBeenCalledTimes(1);

    // First 1008 (e.g. expired grant / slow handshake): invalidates grant and retries with fresh grant.
    sockets[0]?.open();
    sockets[0]?.drop(1008);
    expect(pushed).toHaveBeenLastCalledWith(false);
    await vi.advanceTimersByTimeAsync(500);
    expect(sockets).toHaveLength(2);
    expect(getGrant).toHaveBeenCalledTimes(2);
    sockets[1]?.open();
    expect(sockets[1]?.sent[0]).toEqual({ type: "hello", mode: "app", grant: "v1.grant-2" });

    // Handshake succeeds on retry -> resets the 1008 retry counter.
    sockets[1]?.receive({ type: "ready", mode: "app", heartbeatSeconds: 25 });
    await vi.advanceTimersByTimeAsync(0);
    const sub = sockets[1]?.sent.find((f) => f.type === "subscribe") as Record<string, unknown>;
    sockets[1]?.receive({ type: "subscribed", subscription: sub.subscription, channel: "run.42", revision: 1 });
    await vi.advanceTimersByTimeAsync(0);
    expect(pushed).toHaveBeenLastCalledWith(true);

    // Now simulate persistent 1008 refusals: gets 3 retries with backoff, then gives up permanently.
    sockets[1]?.drop(1008); // refusal #1 -> schedules retry 1 (500ms)
    await vi.advanceTimersByTimeAsync(500);
    expect(sockets).toHaveLength(3);
    sockets[2]?.open();
    sockets[2]?.drop(1008); // refusal #2 -> schedules retry 2 (1000ms)
    await vi.advanceTimersByTimeAsync(1000);
    expect(sockets).toHaveLength(4);
    sockets[3]?.open();
    sockets[3]?.drop(1008); // refusal #3 -> schedules retry 3 (2000ms)
    await vi.advanceTimersByTimeAsync(2000);
    expect(sockets).toHaveLength(5);
    sockets[4]?.open();
    sockets[4]?.drop(1008); // refusal #4 -> budget exhausted, permanently refused

    await vi.advanceTimersByTimeAsync(120_000);
    expect(sockets).toHaveLength(5);
    stop();
  });

  it("rotates past a channel whose grant fails so healthy channels still connect", async () => {
    const channel = createChannel();
    const brokenPushed = vi.fn();
    const healthyPushed = vi.fn();
    const healthyChanged = vi.fn();

    const stopBroken = channel.watchChannel(
      {
        channel: "run.broken",
        getGrant: vi.fn(async () => {
          throw new Error("forbidden");
        }),
      },
      { changed: () => {}, pushed: brokenPushed },
    );
    const stopHealthy = channel.watchChannel(
      {
        channel: "run.healthy",
        getGrant: vi.fn(async () => makeGrant("v1.healthy", 60_000)),
      },
      { changed: healthyChanged, pushed: healthyPushed },
    );

    await vi.advanceTimersByTimeAsync(0);
    expect(sockets).toHaveLength(1);
    const socket = sockets[0] as FakeWebSocket;
    socket.open();
    expect(socket.sent[0]).toEqual({ type: "hello", mode: "app", grant: "v1.healthy" });
    socket.receive({ type: "ready", mode: "app", heartbeatSeconds: 25 });
    await vi.advanceTimersByTimeAsync(0);
    const healthySub = socket.sent.find((f) => f.type === "subscribe" && f.channel === "run.healthy") as Record<
      string,
      unknown
    >;
    expect(healthySub).toBeDefined();
    socket.receive({
      type: "subscribed",
      subscription: healthySub.subscription,
      channel: "run.healthy",
      revision: 3,
    });
    await vi.advanceTimersByTimeAsync(0);
    expect(healthyPushed).toHaveBeenLastCalledWith(true);
    expect(healthyChanged).toHaveBeenLastCalledWith({ reason: "subscribed", revision: 3 });

    stopBroken();
    stopHealthy();
  });

  it("rotates hello seed channel after 1008 so one refused channel does not stall healthy channels", async () => {
    const channel = createChannel();
    const healthyPushed = vi.fn();

    const stopRefused = channel.watchChannel(
      {
        channel: "run.refused",
        getGrant: vi.fn(async () => makeGrant("v1.refused", 60_000)),
      },
      { changed: () => {}, pushed: () => {} },
    );
    const stopHealthy = channel.watchChannel(
      {
        channel: "run.healthy",
        getGrant: vi.fn(async () => makeGrant("v1.healthy", 60_000)),
      },
      { changed: () => {}, pushed: healthyPushed },
    );

    await vi.advanceTimersByTimeAsync(0);
    expect(sockets).toHaveLength(1);
    sockets[0]?.open();
    expect(sockets[0]?.sent[0]).toEqual({ type: "hello", mode: "app", grant: "v1.refused" });
    // Server refuses hello seeded by run.refused with 1008.
    sockets[0]?.drop(1008);

    // Retry rotates to run.healthy's grant, which succeeds!
    await vi.advanceTimersByTimeAsync(500);
    expect(sockets).toHaveLength(2);
    sockets[1]?.open();
    expect(sockets[1]?.sent[0]).toEqual({ type: "hello", mode: "app", grant: "v1.healthy" });
    sockets[1]?.receive({ type: "ready", mode: "app", heartbeatSeconds: 25 });
    await vi.advanceTimersByTimeAsync(0);
    const healthySub = sockets[1]?.sent.find((f) => f.type === "subscribe" && f.channel === "run.healthy") as Record<
      string,
      unknown
    >;
    sockets[1]?.receive({
      type: "subscribed",
      subscription: healthySub.subscription,
      channel: "run.healthy",
      revision: 7,
    });
    await vi.advanceTimersByTimeAsync(0);
    expect(healthyPushed).toHaveBeenLastCalledWith(true);

    stopRefused();
    stopHealthy();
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

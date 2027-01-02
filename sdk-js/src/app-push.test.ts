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

  function createChannel(random = () => 0.5, autoPong = true) {
    return new AppPushChannel(
      "wss://api.custd.com/api/v1/realtime",
      (url) => {
        const socket = new FakeWebSocket(url);
        if (autoPong) {
          const baseSend = socket.send.bind(socket);
          socket.send = (data: string) => {
            baseSend(data);
            const parsed = JSON.parse(data) as { type?: unknown };
            if (parsed.type === "ping" && socket.readyState === 1) socket.receive({ type: "pong" });
          };
        }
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

  it("watches where `window` has no events, as in React Native", async () => {
    vi.stubGlobal("window", {});
    const channel = createChannel();
    const stop = channel.watchChannel(
      { channel: "run.42", getGrant: async () => makeGrant("v1.grant", 100_000) },
      { changed: vi.fn(), pushed: vi.fn() },
    );
    await vi.advanceTimersByTimeAsync(0);
    expect(sockets).toHaveLength(1);
    stop();
    vi.unstubAllGlobals();
  });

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

  it("retries a refused connection quickly a few times, then slowly for as long as it is watched", async () => {
    let seq = 0;
    const getGrant = vi.fn(async () => {
      seq += 1;
      return makeGrant(`v1.grant-${seq}`, 60_000);
    });
    const channel = createChannel();
    const pushed = vi.fn();
    const stop = channel.watchChannel({ channel: "run.42", getGrant }, { changed: () => {}, pushed });
    await vi.advanceTimersByTimeAsync(0);

    // Three quick retries, each with a fresh grant.
    const delays = [500, 1000, 2000];
    for (const [index, delay] of delays.entries()) {
      sockets[index]?.open();
      expect(sockets[index]?.sent[0]).toEqual({ type: "hello", mode: "app", grant: `v1.grant-${index + 1}` });
      sockets[index]?.drop(1008);
      expect(pushed).toHaveBeenLastCalledWith(false);
      await vi.advanceTimersByTimeAsync(delay);
      expect(sockets).toHaveLength(index + 2);
    }

    // Still refused: wait minutes (2 to 5, here the middle) between tries, and never stop.
    for (let attempt = 4; attempt < 7; attempt += 1) {
      sockets[attempt - 1]?.open();
      sockets[attempt - 1]?.drop(1008);
      await vi.advanceTimersByTimeAsync(209_999);
      expect(sockets).toHaveLength(attempt);
      await vi.advanceTimersByTimeAsync(1);
      expect(sockets).toHaveLength(attempt + 1);
    }

    // The refusal was temporary: the watch goes live again by itself.
    await handshake(sockets[6] as FakeWebSocket, 1);
    expect(pushed).toHaveBeenLastCalledWith(true);

    // A connection that stayed up starts the quick retries again.
    await vi.advanceTimersByTimeAsync(10_000);
    sockets[6]?.drop(1008);
    await vi.advanceTimersByTimeAsync(500);
    expect(sockets).toHaveLength(8);
    stop();
  });

  it("keeps backing off when connections are accepted and then refused on subscribe", async () => {
    const channel = createChannel();
    const target = (name: string) => ({ channel: name, getGrant: async () => makeGrant(`v1.${name}`, 300_000) });
    const stopGood = channel.watchChannel(target("run.good"), { changed: () => {}, pushed: () => {} });
    const stopBad = channel.watchChannel(target("run.bad"), { changed: () => {}, pushed: () => {} });
    await vi.advanceTimersByTimeAsync(0);

    // Every connection gets `ready` and one subscription before the server closes it.
    for (let step = 0; step < 60; step += 1) {
      const socket = sockets[sockets.length - 1] as FakeWebSocket;
      if (socket.readyState === 0) {
        await handshake(socket, 1);
        socket.drop(1008);
      }
      await vi.advanceTimersByTimeAsync(1000);
    }
    expect(sockets).toHaveLength(4);
    stopGood();
    stopBad();
  });

  it("tries again at once when a new channel is watched during the slow retries", async () => {
    const channel = createChannel();
    const target = (name: string) => ({ channel: name, getGrant: async () => makeGrant(`v1.${name}`, 300_000) });
    const stopRefused = channel.watchChannel(target("run.refused"), { changed: () => {}, pushed: () => {} });
    await vi.advanceTimersByTimeAsync(0);
    for (let index = 0; index < 4; index += 1) {
      sockets[index]?.open();
      sockets[index]?.drop(1008);
      await vi.advanceTimersByTimeAsync(2000);
    }
    expect(sockets).toHaveLength(4);

    const stopNew = channel.watchChannel(target("run.new"), { changed: () => {}, pushed: () => {} });
    await vi.advanceTimersByTimeAsync(0);
    expect(sockets).toHaveLength(5);
    sockets[4]?.open();
    expect(sockets[4]?.sent[0]).toMatchObject({ grant: "v1.run.new" });
    stopRefused();
    stopNew();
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

  it("ignores stale socket onopen and onmessage callbacks after disconnect and reconnect", async () => {
    const channel = createChannel();
    const changed = vi.fn();
    const pushed = vi.fn();
    const stop1 = channel.watchChannel(
      { channel: "run.42", getGrant: async () => makeGrant("v1.grant-1", 60_000) },
      { changed, pushed },
    );
    await vi.advanceTimersByTimeAsync(0);
    const oldSocket = sockets[0] as FakeWebSocket;
    const oldOnOpen = oldSocket.onopen;
    const oldOnMessage = oldSocket.onmessage;

    // Disconnect detaches all handlers on the old socket.
    stop1();
    expect(oldSocket.onopen).toBeNull();
    expect(oldSocket.onmessage).toBeNull();
    expect(oldSocket.onclose).toBeNull();
    expect(oldSocket.onerror).toBeNull();

    // Start a fresh watch on a replacement socket.
    const stop2 = channel.watchChannel(
      { channel: "run.42", getGrant: async () => makeGrant("v1.grant-2", 60_000) },
      { changed, pushed },
    );
    await vi.advanceTimersByTimeAsync(0);
    const newSocket = sockets[1] as FakeWebSocket;
    expect(newSocket).toBeDefined();

    // Invoking already-captured handlers from the old socket must be a no-op.
    oldSocket.readyState = 1;
    oldOnOpen?.({});
    oldOnMessage?.({ data: JSON.stringify({ type: "ready", mode: "app", heartbeatSeconds: 25 }) });
    oldOnMessage?.({
      data: JSON.stringify({ type: "channel.changed", subscription: "c2", channel: "run.42", revision: 99 }),
    });
    await vi.advanceTimersByTimeAsync(0);

    expect(oldSocket.sent).toHaveLength(0);
    expect(newSocket.sent).toHaveLength(0);
    expect(changed).not.toHaveBeenCalled();

    // The replacement socket still handshakes cleanly.
    await handshake(newSocket, 5);
    expect(pushed).toHaveBeenLastCalledWith(true);
    expect(changed).toHaveBeenLastCalledWith({ reason: "subscribed", revision: 5 });

    stop2();
  });

  it("backs off on repeated grant_expired frames instead of spinning at 0ms", async () => {
    let seq = 0;
    const getGrant = vi.fn(async () => {
      seq += 1;
      return makeGrant(`v1.grant-${seq}`, 60_000);
    });
    const channel = createChannel();
    const pushed = vi.fn();
    const stop = channel.watchChannel({ channel: "run.42", getGrant }, { changed: () => {}, pushed });
    await vi.advanceTimersByTimeAsync(0);

    const socket = sockets[0] as FakeWebSocket;
    socket.open();
    socket.receive({ type: "ready", mode: "app", heartbeatSeconds: 25 });
    await vi.advanceTimersByTimeAsync(0);
    const subscribes = () => socket.sent.filter((f) => f.type === "subscribe");
    expect(subscribes()).toHaveLength(1);

    // 1st grant_expired -> waits 1000ms (no 0ms spin).
    socket.receive({ type: "refused", subscription: "c1", code: "grant_expired" });
    expect(pushed).toHaveBeenLastCalledWith(false);
    await vi.advanceTimersByTimeAsync(999);
    expect(subscribes()).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(subscribes()).toHaveLength(2);
    expect(subscribes()[1]).toMatchObject({ grant: "v1.grant-2" });

    // 2nd consecutive grant_expired -> waits 2000ms.
    socket.receive({ type: "refused", subscription: "c1", code: "grant_expired" });
    await vi.advanceTimersByTimeAsync(1999);
    expect(subscribes()).toHaveLength(2);
    await vi.advanceTimersByTimeAsync(1);
    expect(subscribes()).toHaveLength(3);

    // 3rd consecutive grant_expired -> waits 4000ms.
    socket.receive({ type: "refused", subscription: "c1", code: "grant_expired" });
    await vi.advanceTimersByTimeAsync(3999);
    expect(subscribes()).toHaveLength(3);
    await vi.advanceTimersByTimeAsync(1);
    expect(subscribes()).toHaveLength(4);

    // Subscribed with a non-expired grant resets the retry backoff to 1000ms.
    socket.receive({ type: "subscribed", subscription: "c1", channel: "run.42", revision: 1 });
    await vi.advanceTimersByTimeAsync(0);
    expect(pushed).toHaveBeenLastCalledWith(true);

    socket.receive({ type: "refused", subscription: "c1", code: "grant_expired" });
    await vi.advanceTimersByTimeAsync(999);
    expect(subscribes()).toHaveLength(4);
    await vi.advanceTimersByTimeAsync(1);
    expect(subscribes()).toHaveLength(5);

    stop();
  });

  it("backs off renew when grants are already expired or clock-skewed until positive lifetime returns", async () => {
    let seq = 0;
    let ttlMs = -5_000;
    const getGrant = vi.fn(async () => {
      seq += 1;
      return makeGrant(`v1.grant-${seq}`, ttlMs);
    });
    const channel = createChannel();
    const stop = channel.watchChannel({ channel: "run.42", getGrant }, { changed: () => {}, pushed: () => {} });
    await vi.advanceTimersByTimeAsync(0);

    const socket = sockets[0] as FakeWebSocket;
    await handshake(socket, 1);
    const renews = () => socket.sent.filter((f) => f.type === "renew");
    expect(renews()).toHaveLength(0);

    // First expired renew waits >= 1000ms instead of 0ms.
    await vi.advanceTimersByTimeAsync(999);
    expect(renews()).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(1);
    expect(renews()).toHaveLength(1);

    // Still expired -> retry counter not reset -> waits 2000ms.
    await vi.advanceTimersByTimeAsync(1999);
    expect(renews()).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(renews()).toHaveLength(2);

    // Still expired -> waits 4000ms; switch issuer to return a valid positive-TTL grant.
    ttlMs = 100_000;
    await vi.advanceTimersByTimeAsync(3999);
    expect(renews()).toHaveLength(2);
    await vi.advanceTimersByTimeAsync(1);
    expect(renews()).toHaveLength(3);

    // Positive remaining lifetime resets retry counter and schedules normal 80% renew (80_000ms).
    await vi.advanceTimersByTimeAsync(79_999);
    expect(renews()).toHaveLength(3);
    await vi.advanceTimersByTimeAsync(1);
    expect(renews()).toHaveLength(4);

    stop();
  });

  it("clears cached grants and reconnects with a fresh grant on 4001 without permanent refusal", async () => {
    let seq = 0;
    const getGrant = vi.fn(async () => {
      seq += 1;
      return makeGrant(`v1.grant-${seq}`, 300_000);
    });
    const channel = createChannel();
    const pushed = vi.fn();
    const stop = channel.watchChannel({ channel: "run.42", getGrant }, { changed: () => {}, pushed });
    await vi.advanceTimersByTimeAsync(0);
    expect(sockets).toHaveLength(1);
    sockets[0]?.open();
    expect(sockets[0]?.sent[0]).toEqual({ type: "hello", mode: "app", grant: "v1.grant-1" });

    // 4 consecutive 4001 closes must clear cached grants and keep reconnecting (not permanently refused).
    const delays = [500, 1000, 2000, 4000];
    for (let i = 0; i < delays.length; i += 1) {
      sockets[i]?.drop(4001);
      expect(pushed).toHaveBeenLastCalledWith(false);
      await vi.advanceTimersByTimeAsync(delays[i] as number);
      expect(sockets).toHaveLength(i + 2);
      sockets[i + 1]?.open();
      expect(sockets[i + 1]?.sent[0]).toEqual({ type: "hello", mode: "app", grant: `v1.grant-${i + 2}` });
    }
    expect(getGrant).toHaveBeenCalledTimes(5);

    const lastSocket = sockets[4] as FakeWebSocket;
    lastSocket.receive({ type: "ready", mode: "app", heartbeatSeconds: 25 });
    await vi.advanceTimersByTimeAsync(0);
    const sub = lastSocket.sent.find((f) => f.type === "subscribe") as Record<string, unknown>;
    lastSocket.receive({ type: "subscribed", subscription: sub.subscription, channel: "run.42", revision: 1 });
    await vi.advanceTimersByTimeAsync(0);
    expect(pushed).toHaveBeenLastCalledWith(true);

    stop();
  });

  it("reconnects with jittered backoff on 1013 without permanent refusal", async () => {
    const channel = createChannel();
    const pushed = vi.fn();
    const stop = channel.watchChannel(
      { channel: "run.42", getGrant: async () => makeGrant("v1.steady", 300_000) },
      { changed: () => {}, pushed },
    );
    await vi.advanceTimersByTimeAsync(0);

    // 4 consecutive 1013 closes (> MAX_REFUSED_RETRIES) must keep reconnecting.
    const delays = [500, 1000, 2000, 4000];
    for (let i = 0; i < delays.length; i += 1) {
      sockets[i]?.open();
      sockets[i]?.drop(1013);
      expect(pushed).toHaveBeenLastCalledWith(false);
      await vi.advanceTimersByTimeAsync((delays[i] as number) - 1);
      expect(sockets).toHaveLength(i + 1);
      await vi.advanceTimersByTimeAsync(1);
      expect(sockets).toHaveLength(i + 2);
    }

    await handshake(sockets[4] as FakeWebSocket, 1);
    expect(pushed).toHaveBeenLastCalledWith(true);
    stop();
  });

  it("retries grant_refused frames with bounded exponential backoff", async () => {
    let seq = 0;
    const getGrant = vi.fn(async () => {
      seq += 1;
      return makeGrant(`v1.grant-${seq}`, 60_000);
    });
    const channel = createChannel();
    const pushed = vi.fn();
    const stop = channel.watchChannel({ channel: "run.42", getGrant }, { changed: () => {}, pushed });
    await vi.advanceTimersByTimeAsync(0);

    const socket = sockets[0] as FakeWebSocket;
    socket.open();
    socket.receive({ type: "ready", mode: "app", heartbeatSeconds: 25 });
    await vi.advanceTimersByTimeAsync(0);
    const subscribes = () => socket.sent.filter((f) => f.type === "subscribe");
    expect(subscribes()).toHaveLength(1);

    // 1st grant_refused -> 500ms (0.5 * 1000ms).
    socket.receive({ type: "refused", subscription: "c1", code: "grant_refused" });
    expect(pushed).toHaveBeenLastCalledWith(false);
    await vi.advanceTimersByTimeAsync(499);
    expect(subscribes()).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(subscribes()).toHaveLength(2);
    expect(subscribes()[1]).toMatchObject({ grant: "v1.grant-2" });

    // 2nd grant_refused -> 1000ms (0.5 * 2000ms).
    socket.receive({ type: "refused", subscription: "c1", code: "grant_refused" });
    await vi.advanceTimersByTimeAsync(999);
    expect(subscribes()).toHaveLength(2);
    await vi.advanceTimersByTimeAsync(1);
    expect(subscribes()).toHaveLength(3);
    expect(subscribes()[2]).toMatchObject({ grant: "v1.grant-3" });

    stop();
  });

  it("schedules a retry when renew grant fetch fails", async () => {
    let call = 0;
    const getGrant = vi.fn(async () => {
      call += 1;
      if (call === 2) throw new Error("temporary grant outage");
      return makeGrant(`v1.grant-${call}`, 100_000);
    });
    const channel = createChannel();
    const stop = channel.watchChannel({ channel: "run.42", getGrant }, { changed: () => {}, pushed: () => {} });
    await vi.advanceTimersByTimeAsync(0);

    const socket = sockets[0] as FakeWebSocket;
    await handshake(socket, 1);
    const renews = () => socket.sent.filter((f) => f.type === "renew");

    // Scheduled renew at 80_000ms fails grant fetch -> schedules retry after 500ms (0.5 * 1000ms).
    await vi.advanceTimersByTimeAsync(80_000);
    expect(getGrant).toHaveBeenCalledTimes(2);
    expect(renews()).toHaveLength(0);

    await vi.advanceTimersByTimeAsync(499);
    expect(renews()).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(1);
    expect(getGrant).toHaveBeenCalledTimes(3);
    expect(renews()).toHaveLength(1);
    expect(renews()[0]).toEqual({ type: "renew", grant: "v1.grant-3" });

    stop();
  });

  /** Watches channels `run.1` to `run.<count>`, each with its own counted grant. */
  function watchMany(channel: AppPushChannel, count: number) {
    const getGrant = vi.fn(async () => makeGrant(`v1.grant-${getGrant.mock.calls.length}`, 3_600_000));
    const watches = Array.from({ length: count }, (_, index) => {
      const pushed = vi.fn();
      const stop = channel.watchChannel({ channel: `run.${index + 1}`, getGrant }, { changed: () => {}, pushed });
      return { pushed, stop };
    });
    return { getGrant, watches, stopAll: () => watches.forEach((watch) => void watch.stop()) };
  }

  const subscribed = (socket: FakeWebSocket) =>
    socket.sent.filter((frame) => frame.type === "subscribe").map((frame) => frame.channel);

  it("subscribes no more channels than the server allows and gives a freed place to a waiting one", async () => {
    const channel = createChannel();
    const { getGrant, watches, stopAll } = watchMany(channel, 4);
    await vi.advanceTimersByTimeAsync(0);
    const socket = sockets[0] as FakeWebSocket;
    socket.open();
    socket.receive({ type: "ready", mode: "app", heartbeatSeconds: 25, maxSubscriptions: 2 });
    await vi.advanceTimersByTimeAsync(0);
    expect(subscribed(socket)).toEqual(["run.1", "run.2"]);
    expect(watches[3]?.pushed).toHaveBeenLastCalledWith(false);
    await vi.advanceTimersByTimeAsync(10 * 60_000);
    expect(subscribed(socket)).toHaveLength(2);
    expect(getGrant).toHaveBeenCalledTimes(2);

    watches[0]?.stop();
    await vi.advanceTimersByTimeAsync(0);
    expect(socket.sent.slice(-2)).toMatchObject([{ type: "unsubscribe" }, { type: "subscribe", channel: "run.3" }]);

    // A refused channel must not keep a place that another one can use.
    socket.receive({ type: "refused", subscription: "c2", code: "grant_refused" });
    await vi.advanceTimersByTimeAsync(0);
    expect(subscribed(socket)).toEqual(["run.1", "run.2", "run.3", "run.4"]);
    stopAll();
  });

  it("keeps the grant and waits minutes after subscription_limit, also across a reconnect", async () => {
    const channel = createChannel();
    const { getGrant, stopAll } = watchMany(channel, 1);
    await vi.advanceTimersByTimeAsync(0);
    const ready = async (socket: FakeWebSocket) => {
      socket.open();
      socket.receive({ type: "ready", mode: "app", maxSubscriptions: 32 });
      await vi.advanceTimersByTimeAsync(0);
    };
    await ready(sockets[0] as FakeWebSocket);
    sockets[0]?.receive({ type: "refused", subscription: "c1", code: "subscription_limit" });
    // The server closes a connection that carries no subscription after a minute.
    await vi.advanceTimersByTimeAsync(60_000);
    sockets[0]?.drop(1013);
    await vi.advanceTimersByTimeAsync(149_999);
    expect(sockets).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(sockets).toHaveLength(2);
    await ready(sockets[1] as FakeWebSocket);
    expect(sockets.map((socket) => subscribed(socket).length)).toEqual([1, 1]);
    expect(getGrant).toHaveBeenCalledTimes(1);

    // A place that frees up later is tried on the same connection, and a new channel at once.
    sockets[1]?.receive({ type: "refused", subscription: "c1", code: "subscription_limit" });
    const stopNew = channel.watchChannel({ channel: "run.new", getGrant }, { changed: () => {}, pushed: () => {} });
    await vi.advanceTimersByTimeAsync(0);
    expect(subscribed(sockets[1] as FakeWebSocket)).toEqual(["run.1", "run.new"]);
    await vi.advanceTimersByTimeAsync(210_000);
    expect(subscribed(sockets[1] as FakeWebSocket)).toEqual(["run.1", "run.new", "run.1"]);
    stopNew();
    stopAll();
  });

  it("subscribes once when the socket reconnects during a slow grant request", async () => {
    const channel = createChannel();
    let answer: (grant: AppRealtimeGrant) => void = () => undefined;
    const slow = vi.fn(
      () =>
        new Promise<AppRealtimeGrant>((resolve) => {
          answer = resolve;
        }),
    );
    const { stopAll } = watchMany(channel, 2);
    await vi.advanceTimersByTimeAsync(0);
    await handshake(sockets[0] as FakeWebSocket);
    const pushed = vi.fn();
    const stop = channel.watchChannel({ channel: "run.slow", getGrant: slow }, { changed: () => {}, pushed });
    sockets[0]?.drop(1013);
    await vi.advanceTimersByTimeAsync(500);
    const socket = sockets[1] as FakeWebSocket;
    await handshake(socket);
    answer(makeGrant("v1.slow", 60_000));
    await vi.advanceTimersByTimeAsync(0);
    expect(subscribed(socket)).toEqual(["run.1", "run.2", "run.slow"]);

    // The server already carries it: that is live, not a failure.
    socket.receive({ type: "refused", subscription: "c3", code: "duplicate_subscription" });
    expect(pushed).toHaveBeenLastCalledWith(true);
    await vi.advanceTimersByTimeAsync(47_000);
    expect(subscribed(socket)).toHaveLength(3);
    stop();
    stopAll();
  });

  it.each([
    [
      "throws",
      () => {
        throw new Error("not ready");
      },
    ],
    ["never answers", () => new Promise<AppRealtimeGrant>(() => undefined)],
  ])("goes on with the other channels when one getGrant %s", async (_name, getGrant) => {
    const channel = createChannel();
    const stopBroken = channel.watchChannel({ channel: "run.broken", getGrant }, { changed() {}, pushed() {} });
    const { stopAll } = watchMany(channel, 1);
    for (let waited = 0; waited < 15 && sockets.length === 0; waited += 1) await vi.advanceTimersByTimeAsync(1000);
    await handshake(sockets[0] as FakeWebSocket);
    expect(subscribed(sockets[0] as FakeWebSocket)).toContain("run.1");
    stopBroken();
    stopAll();
  });

  it("replaces a connection that never gets ready", async () => {
    const channel = createChannel();
    const { stopAll } = watchMany(channel, 1);
    await vi.advanceTimersByTimeAsync(0);
    sockets[0]?.open();
    await vi.advanceTimersByTimeAsync(15_500);
    expect(sockets).toHaveLength(2);
    expect(sockets[0]?.readyState).toBe(3);
    await handshake(sockets[1] as FakeWebSocket);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(sockets).toHaveLength(2);
    stopAll();
  });

  it("detects a silent dead connection via heartbeat ping/pong and reconnects", async () => {
    const channel = createChannel(() => 0.5, false);
    const pushed = vi.fn();
    const stop = channel.watchChannel(
      { channel: "run.42", getGrant: async () => makeGrant("v1.ok", 120_000) },
      { changed: () => {}, pushed },
    );
    await vi.advanceTimersByTimeAsync(0);
    const first = sockets[0] as FakeWebSocket;
    await handshake(first, 1);
    expect(pushed).toHaveBeenLastCalledWith(true);

    // After 25s of silence, sends ping; pong keeps the socket alive.
    await vi.advanceTimersByTimeAsync(25_000);
    expect(first.sent[first.sent.length - 1]).toEqual({ type: "ping" });
    first.receive({ type: "pong" });
    await vi.advanceTimersByTimeAsync(15_000);
    expect(sockets).toHaveLength(1);
    expect(pushed).toHaveBeenLastCalledWith(true);

    // Next ping gets no reply -> drops pushed(false) and opens a fresh socket.
    await vi.advanceTimersByTimeAsync(10_000);
    expect(first.sent[first.sent.length - 1]).toEqual({ type: "ping" });
    await vi.advanceTimersByTimeAsync(15_000);
    expect(pushed).toHaveBeenLastCalledWith(false);
    expect(first.readyState).toBe(3);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(sockets).toHaveLength(2);
    stop();
  });

  it("drops live status on window offline and reconnects immediately on online", async () => {
    const fakeWindow = new EventTarget();
    vi.stubGlobal("window", fakeWindow);
    try {
      const channel = createChannel();
      const pushed = vi.fn();
      const stop = channel.watchChannel(
        { channel: "run.42", getGrant: async () => makeGrant("v1.ok", 120_000) },
        { changed: () => {}, pushed },
      );
      await vi.advanceTimersByTimeAsync(0);
      const first = sockets[0] as FakeWebSocket;
      await handshake(first, 1);
      expect(pushed).toHaveBeenLastCalledWith(true);

      fakeWindow.dispatchEvent(new Event("offline"));
      expect(pushed).toHaveBeenLastCalledWith(false);
      expect(first.readyState).toBe(3);

      fakeWindow.dispatchEvent(new Event("online"));
      await vi.advanceTimersByTimeAsync(0);
      expect(sockets).toHaveLength(2);
      stop();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("drops live status when grant renewal fails after the current grant expired", async () => {
    let calls = 0;
    const channel = createChannel();
    const pushed = vi.fn();
    const stop = channel.watchChannel(
      {
        channel: "run.42",
        getGrant: async () => {
          calls += 1;
          if (calls === 1) return makeGrant("v1.short", 10_000);
          throw new Error("network down");
        },
      },
      { changed: () => {}, pushed },
    );
    await vi.advanceTimersByTimeAsync(0);
    await handshake(sockets[0] as FakeWebSocket, 1);
    expect(pushed).toHaveBeenLastCalledWith(true);

    // Move past expiry so the renew failure happens with an expired grant.
    vi.setSystemTime(Date.now() + 11_000);
    await vi.advanceTimersByTimeAsync(8_000);
    expect(pushed).toHaveBeenLastCalledWith(false);
    stop();
  });

  it("paces rapid channel churn within the 64/minute budget without dropping healthy channels", async () => {
    const channel = createChannel();
    const getGrant = vi.fn(async () => makeGrant(`v1.g-${getGrant.mock.calls.length}`, 300_000));
    const healthyChanged = vi.fn();
    const healthyPushed = vi.fn();
    const stopHealthy = channel.watchChannel(
      { channel: "nav.healthy", getGrant },
      { changed: healthyChanged, pushed: healthyPushed },
    );
    await vi.advanceTimersByTimeAsync(0);
    const socket = sockets[0] as FakeWebSocket;
    socket.open();
    socket.receive({ type: "ready", mode: "app", heartbeatSeconds: 25, maxSubscriptions: 32 });
    await vi.advanceTimersByTimeAsync(0);
    const healthySub = socket.sent.find((f) => f.type === "subscribe" && f.channel === "nav.healthy") as Record<
      string,
      unknown
    >;
    socket.receive({
      type: "subscribed",
      subscription: healthySub.subscription,
      channel: "nav.healthy",
      revision: 1,
    });
    await vi.advanceTimersByTimeAsync(0);
    expect(healthyPushed).toHaveBeenLastCalledWith(true);

    // Simulate rapid page navigation: 79 more short-lived watches within 30 seconds (80 total > 64/min).
    const churnPushed: ReturnType<typeof vi.fn>[] = [];
    let lastStop = () => {};
    for (let i = 1; i <= 79; i += 1) {
      const pushed = vi.fn();
      churnPushed.push(pushed);
      const stop = channel.watchChannel({ channel: `page.${i}`, getGrant }, { changed: () => {}, pushed });
      await vi.advanceTimersByTimeAsync(200);
      if (i < 79) stop();
      else lastStop = stop;
    }

    // Must never exceed the server's 64 subscribe/renew frames per 60 seconds.
    expect(subscribed(socket).length).toBeLessThanOrEqual(64);
    // Healthy channel stayed live the whole time on the same socket.
    expect(sockets).toHaveLength(1);
    expect(healthyPushed).toHaveBeenLastCalledWith(true);
    socket.receive({
      type: "channel.changed",
      subscription: healthySub.subscription,
      channel: "nav.healthy",
      revision: 2,
    });
    expect(healthyChanged).toHaveBeenLastCalledWith({ reason: "pushed", revision: 2 });

    // The latest watched page is waiting on timer polling until the 60s window opens.
    expect(churnPushed[78]).toHaveBeenLastCalledWith(false);
    await vi.advanceTimersByTimeAsync(60_000);
    const page79Sub = socket.sent.find((f) => f.type === "subscribe" && f.channel === "page.79");
    expect(page79Sub).toBeDefined();

    lastStop();
    stopHealthy();
  });

  it("backs off on rate_limited without tearing down healthy active channels or discarding grants", async () => {
    let grantCalls = 0;
    const grants = new Map<string, ReturnType<typeof vi.fn>>();
    const grantFor = (name: string) => {
      const fn = vi.fn(async () => {
        grantCalls += 1;
        return makeGrant(`v1.${name}-${grantCalls}`, 300_000);
      });
      grants.set(name, fn);
      return fn;
    };

    const channel = createChannel();
    const healthyChanged = vi.fn();
    const healthyPushed = vi.fn();
    const limitedPushed = vi.fn();
    const stopHealthy = channel.watchChannel(
      { channel: "run.healthy", getGrant: grantFor("healthy") },
      { changed: healthyChanged, pushed: healthyPushed },
    );
    await vi.advanceTimersByTimeAsync(0);
    const socket = sockets[0] as FakeWebSocket;
    const healthySub = await handshake(socket, 1);
    expect(healthyPushed).toHaveBeenLastCalledWith(true);

    const stopLimited = channel.watchChannel(
      { channel: "run.limited", getGrant: grantFor("limited") },
      { changed: () => {}, pushed: limitedPushed },
    );
    await vi.advanceTimersByTimeAsync(0);
    const limitedSub = socket.sent.find((f) => f.type === "subscribe" && f.channel === "run.limited") as Record<
      string,
      unknown
    >;
    expect(limitedSub).toBeDefined();
    expect(grants.get("limited")).toHaveBeenCalledTimes(1);

    // Server refuses only run.limited with rate_limited.
    socket.receive({ type: "refused", subscription: limitedSub.subscription, code: "rate_limited" });
    expect(limitedPushed).toHaveBeenLastCalledWith(false);
    // Healthy channel and socket remain untouched.
    expect(sockets).toHaveLength(1);
    expect(socket.readyState).toBe(1);
    expect(healthyPushed).toHaveBeenLastCalledWith(true);
    socket.receive({
      type: "channel.changed",
      subscription: healthySub.subscription,
      channel: "run.healthy",
      revision: 2,
    });
    expect(healthyChanged).toHaveBeenLastCalledWith({ reason: "pushed", revision: 2 });

    // Does not spin immediately; backs off for 1000ms and reuses the cached grant.
    await vi.advanceTimersByTimeAsync(999);
    expect(subscribed(socket).filter((c) => c === "run.limited")).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(subscribed(socket).filter((c) => c === "run.limited")).toHaveLength(2);
    expect(grants.get("limited")).toHaveBeenCalledTimes(1);

    stopLimited();
    stopHealthy();
  });
});

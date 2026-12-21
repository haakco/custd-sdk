import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AppPushChannel, type AppWebSocket } from "./app-push";

const SITE_KEY = `site_pk_${"a".repeat(32)}`;
const SHARE = "s".repeat(43);
const ITEM_UUID = "11111111-2222-4333-8444-555555555555";

/** A socket the test drives: it opens, delivers server frames and closes when told. */
class FakeSocket implements AppWebSocket {
  readyState = 0;
  onopen: ((event: unknown) => void) | null = null;
  onmessage: ((event: { data: unknown }) => void) | null = null;
  onclose: ((event: { code: number }) => void) | null = null;
  onerror: ((event: unknown) => void) | null = null;
  readonly sent: Record<string, unknown>[] = [];

  constructor(readonly url: string) {}

  send(data: string): void {
    this.sent.push(JSON.parse(data) as Record<string, unknown>);
  }

  close(): void {
    this.readyState = 3;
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

describe("AppPushChannel", () => {
  let sockets: FakeSocket[];

  beforeEach(() => {
    vi.useFakeTimers();
    sockets = [];
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  function createChannel(random = () => 0.5) {
    return new AppPushChannel(
      "wss://api.custd.com/api/v1/realtime",
      SITE_KEY,
      (url) => {
        const socket = new FakeSocket(url);
        sockets.push(socket);
        return socket;
      },
      random,
    );
  }

  function connect(socket: FakeSocket) {
    socket.open();
    socket.receive({ type: "ready", mode: "app", heartbeatSeconds: 25 });
    const subscribe = socket.sent.find((frame) => frame.type === "subscribe") as Record<string, unknown>;
    socket.receive({ type: "subscribed", subscription: subscribe.subscription, itemUuid: ITEM_UUID, revision: 1 });
    return subscribe;
  }

  it("sends hello and subscribe frames, relays changes, and reports pushed state", () => {
    const channel = createChannel();
    const changed = vi.fn();
    const pushed = vi.fn();
    const stop = channel.watch({ linkToken: SHARE, userToken: () => undefined }, { changed, pushed });

    const socket = sockets[0] as FakeSocket;
    expect(socket.url).toBe("wss://api.custd.com/api/v1/realtime");
    const subscribe = connect(socket);
    expect(socket.sent[0]).toEqual({ type: "hello", mode: "app", siteKey: SITE_KEY });
    expect(subscribe).toMatchObject({ type: "subscribe", linkToken: SHARE });
    expect(pushed).toHaveBeenLastCalledWith(true);
    expect(changed).toHaveBeenCalledTimes(1);

    socket.receive({ type: "item.changed", subscription: subscribe.subscription, itemUuid: ITEM_UUID, revision: 2 });
    expect(changed).toHaveBeenCalledTimes(2);

    stop();
    expect(socket.sent[socket.sent.length - 1]).toMatchObject({ type: "unsubscribe" });
    expect(socket.readyState).toBe(3);
  });

  it("resubscribes with the signed-in user's new token after a refusal or refreshCredentials", () => {
    let token = "user-1";
    const channel = createChannel();
    const pushed = vi.fn();
    const stop = channel.watch({ linkToken: SHARE, userToken: () => token }, { changed: () => {}, pushed });
    const socket = sockets[0] as FakeSocket;
    const subscribe = connect(socket);
    const subscribes = () => socket.sent.filter((frame) => frame.type === "subscribe");

    token = "user-2";
    socket.receive({ type: "refused", subscription: subscribe.subscription, code: "user_refused" });
    expect(subscribes().map((frame) => frame.userToken)).toEqual(["user-1", "user-2"]);

    token = "user-3";
    channel.refreshCredentials();
    expect(socket.sent.slice(-2).map((frame) => frame.type)).toEqual(["unsubscribe", "subscribe"]);
    expect(subscribes().map((frame) => frame.userToken)).toEqual(["user-1", "user-2", "user-3"]);
    stop();
  });

  it("stops reconnecting when the server refuses push", async () => {
    const channel = createChannel();
    const pushed = vi.fn();
    const stop = channel.watch({ linkToken: SHARE, userToken: () => undefined }, { changed: () => {}, pushed });
    const socket = sockets[0] as FakeSocket;
    socket.open();
    socket.drop(1008);
    expect(pushed).toHaveBeenLastCalledWith(false);
    await vi.advanceTimersByTimeAsync(120_000);
    expect(sockets).toHaveLength(1);
    stop();
  });

  it("waits a random part of the capped backoff before each reconnect", async () => {
    const channel = createChannel();
    const stop = channel.watch(
      { linkToken: SHARE, userToken: () => undefined },
      { changed: () => {}, pushed: () => {} },
    );
    (sockets[0] as FakeSocket).drop(1006);
    await vi.advanceTimersByTimeAsync(499);
    expect(sockets).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(sockets).toHaveLength(2);
    (sockets[1] as FakeSocket).drop(1006);
    await vi.advanceTimersByTimeAsync(999);
    expect(sockets).toHaveLength(2);
    await vi.advanceTimersByTimeAsync(1);
    expect(sockets).toHaveLength(3);
    stop();
  });
});

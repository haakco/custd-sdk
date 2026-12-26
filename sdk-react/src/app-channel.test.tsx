// @vitest-environment jsdom
import type { AppChannelWatchHandle, AppRealtimeGrant, WatchChannelOptions } from "@haakco/custd-sdk/browser";
import { createFakeRealtimeChannel, FakeWebSocket } from "@haakco/custd-sdk/testing";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CUSTD_CHANNEL_STATUSES, useChannel } from "./app-channel.js";
import { CustdHostedAppProvider } from "./hosted-app.js";

const API = "https://api.custd.com";

type RunSnapshot = { step: string };

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

function RunChannelView({
  channel,
  load,
  getGrant,
  watchChannel,
}: {
  channel: string | null | undefined;
  load: (signal: AbortSignal) => Promise<RunSnapshot>;
  getGrant: () => Promise<AppRealtimeGrant>;
  watchChannel?: (options: WatchChannelOptions) => AppChannelWatchHandle;
}) {
  const result = useChannel<RunSnapshot>(channel, { load, getGrant, watchChannel });
  return (
    <div>
      <p>
        {result.status === "live" || result.status === "checking"
          ? `${result.status}:${result.data.step}`
          : result.status === "error"
            ? result.data
              ? `error:${result.error.message}:${result.data.step}`
              : `error:${result.error.message}`
            : result.status}
      </p>
      <button type="button" onClick={result.refresh}>
        retry
      </button>
    </div>
  );
}

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("useChannel", () => {
  it("stays idle when no channel name is given", () => {
    const load = vi.fn(async () => ({ step: "never" }));
    render(
      <RunChannelView
        channel={null}
        load={load}
        getGrant={async () => ({ token: "t", expiresAt: "2026-12-15T18:00:00Z" })}
      />,
    );
    expect(screen.getByText(CUSTD_CHANNEL_STATUSES.idle)).toBeTruthy();
    expect(load).not.toHaveBeenCalled();
  });

  it("transitions loading -> live, updates on pushed change, falls back to checking, and cleans up on unmount", async () => {
    const realtime = createFakeRealtimeChannel();
    let currentStep = "step 1";
    const load = vi.fn(async () => ({ step: currentStep }));

    const { unmount } = render(
      <RunChannelView
        channel="run.42"
        load={load}
        getGrant={async () => ({ token: "unused", expiresAt: "2026-12-15T18:00:00Z" })}
        watchChannel={realtime.watchChannel}
      />,
    );
    await waitFor(() => expect(screen.getByText("live:step 1")).toBeTruthy());
    expect(realtime.watchedChannels()).toEqual(["run.42"]);

    currentStep = "step 2";
    await act(async () => {
      await realtime.emitChange("run.42", 2);
    });
    await waitFor(() => expect(screen.getByText("live:step 2")).toBeTruthy());

    currentStep = "step 3";
    await act(async () => {
      await realtime.drop("run.42");
    });
    await waitFor(() => expect(screen.getByText("checking:step 3")).toBeTruthy());

    currentStep = "step 4";
    await act(async () => {
      await realtime.reconnect("run.42", 4);
    });
    await waitFor(() => expect(screen.getByText("live:step 4")).toBeTruthy());

    unmount();
    expect(realtime.watchCount()).toBe(0);
  });

  it("stays loading while the initial load is pending", async () => {
    const realtime = createFakeRealtimeChannel();
    let resolveLoad!: (value: RunSnapshot) => void;
    const load = vi.fn(
      () =>
        new Promise<RunSnapshot>((resolve) => {
          resolveLoad = resolve;
        }),
    );

    render(
      <RunChannelView
        channel="run.1"
        load={load}
        getGrant={async () => ({ token: "unused", expiresAt: "2026-12-15T18:00:00Z" })}
        watchChannel={realtime.watchChannel}
      />,
    );

    expect(screen.getByText(CUSTD_CHANNEL_STATUSES.loading)).toBeTruthy();

    await act(async () => {
      resolveLoad({ step: "loaded" });
    });
    await waitFor(() => expect(screen.getByText("live:loaded")).toBeTruthy());
  });

  it("reports error on load failure, preserves previous data across mode changes, and recovers on refresh", async () => {
    const realtime = createFakeRealtimeChannel();
    let failNext = true;
    let step = "initial";
    const load = vi.fn(async () => {
      if (failNext) throw new Error("server down");
      return { step };
    });

    render(
      <RunChannelView
        channel="run.99"
        load={load}
        getGrant={async () => ({ token: "unused", expiresAt: "2026-12-15T18:00:00Z" })}
        watchChannel={realtime.watchChannel}
      />,
    );
    await waitFor(() => expect(screen.getByText("error:server down")).toBeTruthy());

    failNext = false;
    step = "step 1";
    fireEvent.click(screen.getByRole("button", { name: "retry" }));
    await waitFor(() => expect(screen.getByText("live:step 1")).toBeTruthy());

    // Subsequent refresh fails: preserves previous data and reports error.
    failNext = true;
    await act(async () => {
      await realtime.emitChange("run.99", 2);
    });
    await waitFor(() => expect(screen.getByText("error:server down:step 1")).toBeTruthy());

    // Subsequent realtime mode transitions (polling / live) must NOT overwrite status: "error".
    act(() => {
      realtime.setMode("polling", "run.99");
    });
    expect(screen.getByText("error:server down:step 1")).toBeTruthy();

    act(() => {
      realtime.setMode("live", "run.99");
    });
    expect(screen.getByText("error:server down:step 1")).toBeTruthy();

    // Only a successful load clears the error state.
    failNext = false;
    step = "recovered";
    fireEvent.click(screen.getByRole("button", { name: "retry" }));
    await waitFor(() => expect(screen.getByText("live:recovered")).toBeTruthy());
  });

  it("aborts a load that never settles, shows the error and loads again", async () => {
    vi.useFakeTimers();
    const signals: AbortSignal[] = [];
    const load = (signal: AbortSignal) => {
      signals.push(signal);
      return signals.length === 1 ? new Promise<RunSnapshot>(() => undefined) : Promise.resolve({ step: "done" });
    };
    const getGrant = async () => ({ token: "unused", expiresAt: "2026-12-15T18:00:00Z" });
    render(<RunChannelView channel="run.42" load={load} getGrant={getGrant} />);
    await act(() => vi.advanceTimersByTimeAsync(30_000));
    expect(signals[0]?.aborted).toBe(true);
    expect(screen.getByText(/^error:.*30000 ms/)).toBeTruthy();
    await act(() => vi.advanceTimersByTimeAsync(10_000));
    expect(screen.getByText("checking:done")).toBeTruthy();
  });

  it("uses the CustdHostedAppProvider shared realtime channel and closes the socket on unmount", async () => {
    const sockets: FakeWebSocket[] = [];
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      if (String(input).endsWith("/.well-known/custd.json")) {
        return json({
          apiBaseUrl: API,
          host: "done-when.apps.custd.com",
          siteUuid: "site-1",
          browserKey: "site_pk_test",
          environment: "prod",
          capabilities: [],
        });
      }
      return json({}, 404);
    });

    let step = "initial";
    const load = vi.fn(async () => ({ step }));
    const getGrant = vi.fn(async () => ({
      token: "v1.provider-grant",
      expiresAt: new Date(Date.now() + 300_000).toISOString(),
    }));

    const { unmount } = render(
      <CustdHostedAppProvider
        options={{
          discoveryUrl: "https://done-when.apps.custd.com/.well-known/custd.json",
          fetch: fetchMock,
          webSocket: (url) => {
            const socket = new FakeWebSocket(url);
            sockets.push(socket);
            return socket;
          },
        }}
      >
        <RunChannelView channel="run.7" load={load} getGrant={getGrant} />
      </CustdHostedAppProvider>,
    );

    await waitFor(() => expect(screen.getByText("checking:initial")).toBeTruthy());
    await waitFor(() => expect(sockets).toHaveLength(1));

    const socket = sockets[0] as FakeWebSocket;
    await act(async () => {
      socket.open();
      socket.receive({ type: "ready", mode: "app", heartbeatSeconds: 25 });
      await Promise.resolve();
      await Promise.resolve();
      socket.receive({ type: "subscribed", subscription: "c1", revision: 1 });
    });

    await waitFor(() => expect(screen.getByText("live:initial")).toBeTruthy());
    expect(socket.sent[0]).toEqual({ type: "hello", mode: "app", grant: "v1.provider-grant" });
    expect("siteKey" in (socket.sent[0] ?? {})).toBe(false);
    expect(socket.sent[1]).toEqual({
      type: "subscribe",
      subscription: "c1",
      channel: "run.7",
      grant: "v1.provider-grant",
    });

    step = "pushed-update";
    await act(async () => {
      socket.receive({ type: "channel.changed", subscription: "c1", channel: "run.7", revision: 2 });
    });
    await waitFor(() => expect(screen.getByText("live:pushed-update")).toBeTruthy());

    unmount();
    expect(socket.readyState).toBe(3);
    expect(socket.closeCode).toBe(1000);
  });
});

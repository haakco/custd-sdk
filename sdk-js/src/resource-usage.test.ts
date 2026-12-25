import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { TelemetrySystemLive } from "./analytics-events.js";
import { CustdClient } from "./index.js";
import { resourceUsageDelayMs, watchResourceUsage } from "./resource-usage.js";
import type { ResourceUsageLive } from "./shared-types.js";

const NOW = Date.parse("2026-12-25T10:00:00Z");
const env = { companySlug: "acme", projectEnvironmentUuid: "env-1" };

function live(nextSampleInMs: number, intervalSeconds = 10): ResourceUsageLive {
  const time = new Date(Date.now()).toISOString();
  return {
    source: "own_system",
    state: "measured",
    nextSampleAt: new Date(Date.now() + nextSampleInMs).toISOString(),
    intervalSeconds,
    total: { key: "total", label: "Total", kind: "total", state: "measured", current: { time }, limits: {} },
    parts: [],
    recent: [],
  };
}

beforeEach(() => {
  vi.useFakeTimers({ now: NOW });
});
afterEach(() => {
  vi.useRealTimers();
});

describe("resourceUsageDelayMs", () => {
  it.each([
    ["waits for the next sample", "2026-12-25T10:00:09Z", 15, 9_500],
    ["a sample time that passed", "2026-12-25T09:00:00Z", 15, 15_000],
    ["a sample time too far ahead", "2026-12-25T11:00:00Z", 15, 15_000],
    ["an unreadable sample time", "", 15, 15_000],
    ["no interval never makes a tight loop", "2026-12-25T10:00:00Z", 0, 5_000],
    ["an unreadable interval", "", Number.NaN, 5_000],
  ])("%s", (_name, nextSampleAt, intervalSeconds, want) => {
    expect(resourceUsageDelayMs({ nextSampleAt, intervalSeconds }, NOW)).toBe(want);
  });
});

describe("watchResourceUsage", () => {
  it("reads again when the next sample is due", async () => {
    const readAt: number[] = [];
    const watch = watchResourceUsage(async () => {
      readAt.push(Date.now() - NOW);
      return live(9_000);
    });
    await watch.next();
    const second = watch.next();
    await vi.advanceTimersByTimeAsync(9_499);
    expect(readAt).toEqual([0]);
    await vi.advanceTimersByTimeAsync(1);
    await second;
    expect(readAt).toEqual([0, 9_500]);
    await watch.return();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("follows one of a client's own systems by its usage", async () => {
    const system: TelemetrySystemLive["system"] = {
      id: "system-1",
      kind: "host",
      name: "web-1",
      state: "measured",
      lastSeenAt: new Date(NOW).toISOString(),
    };
    const read = vi.fn(async (): Promise<TelemetrySystemLive> => ({ system, usage: live(9_000) }));
    const watch = watchResourceUsage(read);
    expect((await watch.next()).value?.system.name).toBe("web-1");
    const second = watch.next();
    await vi.advanceTimersByTimeAsync(9_499);
    expect(read).toHaveBeenCalledOnce();
    await vi.advanceTimersByTimeAsync(1);
    await second;
    expect(read).toHaveBeenCalledTimes(2);
  });

  it("throws a failed read when nothing handles it", async () => {
    const watch = watchResourceUsage(async () => {
      throw new Error("hosting unavailable");
    });
    await expect(watch.next()).rejects.toThrow("hosting unavailable");
  });

  it("reports a failed read to onError and goes on after the interval", async () => {
    const onError = vi.fn();
    const read = vi.fn<() => Promise<ResourceUsageLive>>().mockRejectedValueOnce(new Error("hosting unavailable"));
    read.mockImplementation(async () => live(9_000));
    const first = watchResourceUsage(read, { onError }).next();
    await vi.advanceTimersByTimeAsync(14_999);
    expect(onError).toHaveBeenCalledOnce();
    expect(read).toHaveBeenCalledOnce();
    await vi.advanceTimersByTimeAsync(1);
    expect((await first).value?.source).toBe("own_system");
  });

  it("ends without an error when it is cancelled while waiting or reading", async () => {
    const waiting = new AbortController();
    const watch = watchResourceUsage(async () => live(9_000), { signal: waiting.signal });
    await watch.next();
    const next = watch.next();
    await vi.advanceTimersByTimeAsync(1_000);
    waiting.abort();
    expect(await next).toEqual({ done: true, value: undefined });
    expect(vi.getTimerCount()).toBe(0);

    const reading = new AbortController();
    const onError = vi.fn();
    const cancelled = watchResourceUsage(
      async (signal) => {
        reading.abort();
        signal?.throwIfAborted();
        return live(9_000);
      },
      { signal: reading.signal, onError },
    );
    expect(await cancelled.next()).toEqual({ done: true, value: undefined });
    expect(onError).not.toHaveBeenCalled();
  });
});

describe("app hosting usage", () => {
  it("keeps a missing reading apart from zero and reads absent lists as empty", async () => {
    const total = {
      key: "total",
      label: "Total",
      kind: "total",
      state: "partial",
      current: { time: "2026-12-25T10:00:00Z", cpuCores: 0 },
      limits: {},
    };
    const fetchMock = vi.fn(
      async (_url: RequestInfo | URL) =>
        new Response(JSON.stringify({ source: "hosted_app", range: "7d", total, parts: null, events: null }), {
          headers: { "content-type": "application/json" },
        }),
    );
    const client = new CustdClient({ baseUrl: "https://api.custd.com", getToken: () => "t", fetch: fetchMock });
    const report = await client.appHosting.usage(env, "7d");
    expect(String(fetchMock.mock.calls[0]?.[0])).toMatch(/\/environments\/env-1\/usage\?range=7d$/);
    expect(report.total.current.cpuCores).toBe(0);
    expect(report.total.current.memoryBytes).toBeUndefined();
    expect(report.parts).toEqual([]);
    expect(report.events).toEqual([]);
  });
});

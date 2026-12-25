// @vitest-environment jsdom
import { CustdClient } from "@haakco/custd-sdk";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useTelemetrySystemLive, useTelemetrySystemUsage } from "./telemetry-system-usage.js";

function setup() {
  const urls: string[] = [];
  const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    urls.push(String(input));
    const usage = { nextSampleAt: new Date(Date.now() + 9_000).toISOString(), intervalSeconds: 10 };
    return Response.json({ system: { id: "system-1", name: "web-1" }, usage });
  });
  const custd = new CustdClient({ baseUrl: "https://api.custd.com", getToken: () => "t", fetch: fetchMock });
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
  return { client: custd.analytics, wrapper, urls };
}

const advance = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("own system usage hooks", () => {
  it("reads live usage again when the system's next sample is due", async () => {
    const { client, wrapper, urls } = setup();
    const { result } = renderHook(() => useTelemetrySystemLive(client, "system-1", "fastest"), { wrapper });
    await advance(0);
    expect(result.current.data?.system.name).toBe("web-1");
    expect(urls[0]).toMatch(/\/telemetry\/systems\/system-1\/live\?speed=fastest$/);
    await advance(9_400);
    expect(urls).toHaveLength(1);
    await advance(200);
    expect(urls).toHaveLength(2);
  });

  it("reads usage over a window once", async () => {
    const { client, wrapper, urls } = setup();
    renderHook(() => useTelemetrySystemUsage(client, "system-1", "7d"), { wrapper });
    await advance(60_000);
    expect(urls).toEqual([expect.stringMatching(/\/telemetry\/systems\/system-1\/usage\?range=7d$/)]);
  });
});

// @vitest-environment jsdom
import { CustdClient } from "@haakco/custd-sdk";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useAppHostingUsage, useAppHostingUsageLive } from "./app-hosting-usage.js";

const env = { companySlug: "acme", projectEnvironmentUuid: "env-1" };

function reading() {
  return {
    source: "hosted_app",
    state: "measured",
    nextSampleAt: new Date(Date.now() + 9_000).toISOString(),
    intervalSeconds: 10,
    total: { key: "total", current: { time: new Date().toISOString(), cpuCores: 0 }, limits: {} },
    parts: null,
    recent: null,
  };
}

function setup() {
  let failing = false;
  const urls: string[] = [];
  const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    urls.push(String(input));
    return failing
      ? new Response(JSON.stringify({ code: "hosting_unavailable" }), { status: 404 })
      : new Response(JSON.stringify(reading()), { headers: { "content-type": "application/json" } });
  });
  const custd = new CustdClient({ baseUrl: "https://api.custd.com", getToken: () => "t", fetch: fetchMock });
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
  const fail = (value: boolean) => {
    failing = value;
  };
  return { client: custd.appHosting, wrapper, urls, fail };
}

const advance = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("app hosting usage hooks", () => {
  it("reads live usage again when the next sample is due and stops on unmount", async () => {
    const { client, wrapper, urls } = setup();
    const { result, unmount } = renderHook(() => useAppHostingUsageLive(client, env, "fastest"), { wrapper });
    await advance(0);
    expect(result.current.data?.total.current.cpuCores).toBe(0);
    expect(result.current.data?.total.current.memoryBytes).toBeUndefined();
    expect(urls[0]).toMatch(/\/environments\/env-1\/usage\/live\?speed=fastest$/);

    await advance(9_400);
    expect(urls).toHaveLength(1);
    await advance(200);
    expect(urls).toHaveLength(2);

    unmount();
    await advance(60_000);
    expect(urls).toHaveLength(2);
  });

  it("shows a failed read, keeps the last reading and tries again after one interval", async () => {
    const { client, wrapper, urls, fail } = setup();
    const { result } = renderHook(() => useAppHostingUsageLive(client, env), { wrapper });
    await advance(0);
    fail(true);
    await advance(9_600);
    expect(result.current.isError).toBe(true);
    expect(result.current.data?.intervalSeconds).toBe(10);

    fail(false);
    await advance(9_000);
    expect(urls).toHaveLength(2);
    await advance(1_100);
    expect(result.current.isSuccess).toBe(true);
    expect(urls).toHaveLength(3);
  });

  it("reads usage over a window once", async () => {
    const { client, wrapper, urls } = setup();
    const { result } = renderHook(() => useAppHostingUsage(client, env, "7d"), { wrapper });
    await advance(60_000);
    expect(result.current.data?.parts).toEqual([]);
    expect(urls).toEqual([expect.stringMatching(/\/environments\/env-1\/usage\?range=7d$/)]);
  });
});

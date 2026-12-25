// @vitest-environment jsdom
import { CustdClient, type TelemetryRuntimeHealthLookup } from "@haakco/custd-sdk";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { useTelemetryRuntimeHealth } from "./index.js";

afterEach(cleanup);

it("looks up routes once, and again when the lookup changes", async () => {
  const known = { serviceName: "web", telemetryCoverage: "slow_only", serverErrors: 1, slowRequests: 3 };
  const fetchMock = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
    const { routes } = JSON.parse(String(init?.body)) as TelemetryRuntimeHealthLookup;
    return Response.json({ routes: routes.map(({ route }) => ({ ...known, route })) });
  });
  const { analytics } = new CustdClient({ baseUrl: "https://api.custd.com", getToken: () => "t", fetch: fetchMock });
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
  const { result, rerender } = renderHook(
    ({ route }) => useTelemetryRuntimeHealth(analytics, { serviceName: "web", routes: [{ route }] }),
    { wrapper, initialProps: { route: "/cases" } },
  );

  await waitFor(() => expect(result.current.data?.routes[0]).toMatchObject({ route: "/cases", serverErrors: 1 }));
  expect(result.current.data?.routes[0]?.errorRate).toBeUndefined();
  rerender({ route: "/cases" });
  expect(fetchMock).toHaveBeenCalledTimes(1);
  expect(String(fetchMock.mock.calls[0]?.[0])).toMatch(/\/telemetry\/health\/lookup$/);

  rerender({ route: "/new" });
  await waitFor(() => expect(result.current.data?.routes[0]?.route).toBe("/new"));
  expect(fetchMock).toHaveBeenCalledTimes(2);
});

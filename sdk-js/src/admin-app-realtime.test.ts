import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  APP_REALTIME_PUBLISH_DEFAULT_TIMEOUT_MS,
  APP_REALTIME_STATES,
  type AppRealtimeGrant,
  type AppRealtimeGrantRequest,
  type AppRealtimePublishBatch,
  type AppRealtimePublishResult,
  type AppRealtimeStatus,
} from "./admin-app-realtime";
import { CustdClient } from "./index";

type AppRealtimeFixture = {
  publishRequest: AppRealtimePublishBatch;
  publishResult: AppRealtimePublishResult;
  grantRequest: AppRealtimeGrantRequest;
  grant: AppRealtimeGrant;
  statusLive: AppRealtimeStatus;
  statusIdle: AppRealtimeStatus;
};

const fixture = JSON.parse(
  readFileSync(new URL("../../contract-fixtures/app-realtime.json", import.meta.url), "utf8"),
) as AppRealtimeFixture;

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function newClient(fetchImpl: ReturnType<typeof vi.fn>): CustdClient {
  return new CustdClient({
    baseUrl: "http://localhost:8080",
    getToken: () => "app-server-token",
    fetch: fetchImpl as unknown as typeof fetch,
  });
}

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("app realtime server routes", () => {
  it("publishes channel changes to /api/v1/realtime/environments/{environmentId}/changes", async () => {
    const fetchImpl = vi.fn(async () => jsonResponse(fixture.publishResult, 202));
    const client = newClient(fetchImpl);

    const result = await client.admin.authProjects.publishAppRealtimeChanges("done when", fixture.publishRequest);
    expect(result).toEqual(fixture.publishResult);

    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("http://localhost:8080/api/v1/realtime/environments/done%20when/changes");
    expect(init.method).toBe("POST");
    expect(JSON.parse(String(init.body))).toEqual(fixture.publishRequest);
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });

  it("aborts slow publish calls after the short default timeout so app writes never block", async () => {
    vi.useFakeTimers();
    let seenSignal: AbortSignal | undefined;
    const fetchImpl = vi.fn(
      (_url: string, init?: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          seenSignal = init?.signal ?? undefined;
          seenSignal?.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")));
        }),
    );
    const client = newClient(fetchImpl);

    const pending = client.admin.authProjects.publishAppRealtimeChanges("done-when", fixture.publishRequest);
    const assertion = expect(pending).rejects.toThrow();
    await vi.advanceTimersByTimeAsync(APP_REALTIME_PUBLISH_DEFAULT_TIMEOUT_MS);
    await assertion;
    expect(seenSignal?.aborted).toBe(true);
  });

  it("creates a listen-only grant at /api/v1/realtime/environments/{environmentId}/grants", async () => {
    const fetchImpl = vi.fn(async () => jsonResponse(fixture.grant, 200));
    const client = newClient(fetchImpl);

    const grant = await client.admin.authProjects.createAppRealtimeGrant("done-when", fixture.grantRequest);
    expect(grant).toEqual(fixture.grant);

    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("http://localhost:8080/api/v1/realtime/environments/done-when/grants");
    expect(init.method).toBe("POST");
    expect(JSON.parse(String(init.body))).toEqual(fixture.grantRequest);
  });

  it("reads live and idle status at /api/v1/realtime/environments/{environmentId}/status", async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse(fixture.statusLive, 200))
      .mockResolvedValueOnce(jsonResponse(fixture.statusIdle, 200));
    const client = newClient(fetchImpl);

    const live = await client.admin.authProjects.getAppRealtimeStatus("done-when");
    expect(live).toEqual(fixture.statusLive);
    expect(live.state).toBe(APP_REALTIME_STATES.live);
    expect(live.lastPublishedAt).toBe("2026-12-15T17:55:00Z");

    const idle = await client.admin.authProjects.getAppRealtimeStatus("done-when");
    expect(idle).toEqual(fixture.statusIdle);
    expect(idle.state).toBe(APP_REALTIME_STATES.idle);
    expect(idle.lastPublishedAt).toBeUndefined();

    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("http://localhost:8080/api/v1/realtime/environments/done-when/status");
    expect(init.method).toBe("GET");
  });
});

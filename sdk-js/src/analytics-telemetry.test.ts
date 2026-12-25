import { describe, expect, it, vi } from "vitest";
import { CustdClient, OAUTH_PURPOSE_TELEMETRY } from "./index";

function analyticsRecording() {
  const fetchImpl = vi.fn<typeof fetch>(async () => Response.json({}));
  const client = new CustdClient({ baseUrl: "http://localhost:8080", getToken: () => "token", fetch: fetchImpl });
  const sentBody = (): unknown => JSON.parse(String(fetchImpl.mock.calls[0]?.[1]?.body));
  return { analytics: client.analytics, fetchImpl, sentBody };
}

const from = "2026-11-20T06:00:00Z";

describe("telemetry searches", () => {
  it("sends each request under its own field names and leaves its values alone", async () => {
    const { analytics, sentBody } = analyticsRecording();
    const context = { serviceName: "api", traceId: "t", anchor: from, window: 60_000_000_000, limit: 10 };
    await analytics.getTelemetryLogContext(context);
    expect(sentBody()).toEqual(context);
  });

  it("sends a zero duration and a false flag", async () => {
    const { analytics, sentBody } = analyticsRecording();
    await analytics.searchTelemetryTraces({ minDurationMs: 0, errorsOnly: false });
    expect(sentBody()).toEqual({ minDurationMs: 0, errorsOnly: false });
  });

  it("omits what the caller leaves out, in a body and in a query", async () => {
    const { analytics, fetchImpl, sentBody } = analyticsRecording();
    await analytics.searchTelemetryTraces();
    await analytics.getTelemetryDependencies();
    expect(sentBody()).toEqual({});
    expect(String(fetchImpl.mock.calls[1]?.[0])).toBe("http://localhost:8080/api/v1/telemetry/dependencies");
  });

  it("looks up many routes at once, and reads a missing rate as missing", async () => {
    const answer = {
      routes: [
        { serviceName: "api", route: "/cases", telemetryCoverage: "slow_only", serverErrors: 0, slowRequests: 3 },
        { serviceName: "api", route: "/new", telemetryCoverage: "uninstrumented", serverErrors: 0, slowRequests: 0 },
      ],
    };
    const fetchImpl = vi.fn<typeof fetch>(async () => Response.json(answer));
    const client = new CustdClient({ baseUrl: "http://localhost:8080", getToken: () => "token", fetch: fetchImpl });
    const lookup = { routes: [{ method: "GET", route: "/cases" }, { route: "/new" }], windowHours: 48 };
    const { routes } = await client.analytics.getTelemetryRuntimeHealth(lookup);
    expect(JSON.parse(String(fetchImpl.mock.calls[0]?.[1]?.body))).toEqual(lookup);
    expect(routes.map((route) => [route.telemetryCoverage, route.errorRate])).toEqual([
      ["slow_only", undefined],
      ["uninstrumented", undefined],
    ]);
  });

  it("reads an incident's route health as a list, and the code of a span", async () => {
    const known = { serviceName: "api", telemetryCoverage: "instrumented", serverErrors: 2, slowRequests: 0 };
    const answer = {
      anchor: "trace",
      health: [{ ...known, route: "/cases", slowSql: null }],
      trace: { spans: [{ spanId: "s-1", codePath: "src/cases.ts", codeFunction: "Case.close", codeLine: 12 }] },
    };
    const fetchImpl = vi.fn<typeof fetch>(async () => Response.json(answer));
    const client = new CustdClient({ baseUrl: "http://localhost:8080", getToken: () => "token", fetch: fetchImpl });
    const { health, trace } = await client.analytics.getTelemetryIncidentContext({ traceId: "t-1" });
    expect(health?.map((route) => [route.serverErrors, route.p95Ms, route.slowSql])).toEqual([[2, undefined, []]]);
    expect(trace?.spans[0]).toMatchObject({ codePath: "src/cases.ts", codeFunction: "Case.close", codeLine: 12 });
  });

  it("searches the traces of one site", async () => {
    const { analytics, sentBody } = analyticsRecording();
    await analytics.searchTelemetryTraces({ siteUuid: "site-1" });
    expect(sentBody()).toEqual({ siteUuid: "site-1" });
  });

  it("creates a credential that only sends the telemetry of one site", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async () => Response.json({}));
    const client = new CustdClient({ baseUrl: "http://localhost:8080", getToken: () => "token", fetch: fetchImpl });
    const request = { clientId: "shop-telemetry", companySlug: "acme", siteUuid: "site-1" };
    await client.admin.oauthClients.create({ ...request, purposeProfile: OAUTH_PURPOSE_TELEMETRY });
    expect(JSON.parse(String(fetchImpl.mock.calls[0]?.[1]?.body))).toEqual({ ...request, purposeProfile: "telemetry" });
  });
});

describe("stored metrics and own systems", () => {
  it("sends a metric query's filters and nothing the caller leaves out", async () => {
    const { analytics, sentBody } = analyticsRecording();
    const query = { metric: "system.cpu.time", filters: [{ label: "host.name", value: "web-1" }], groupBy: ["state"] };
    await analytics.queryTelemetryMetric(query);
    expect(sentBody()).toEqual(query);
  });

  it("keeps a missing peak apart from zero and reads absent lists as empty", async () => {
    const answer = { peaks: { cpuCores: 0 }, usage: { source: "own_system", parts: null, events: null } };
    const fetchImpl = vi.fn<typeof fetch>(async () => Response.json(answer));
    const client = new CustdClient({ baseUrl: "http://localhost:8080", getToken: () => "token", fetch: fetchImpl });
    const { peaks, usage } = await client.analytics.getTelemetrySystemUsage("system-1");
    expect([peaks.cpuCores, peaks.memoryBytes]).toEqual([0, undefined]);
    expect([usage.parts, usage.events]).toEqual([[], []]);
  });
});

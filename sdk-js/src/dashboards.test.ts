import { describe, expect, it } from "vitest";
import { CustdClient } from "./index.js";

describe("DashboardsClient and Stage 4 telemetry contracts", () => {
  it("sends X-Dashboard-Share-Token without Authorization on public share calls and supports Stage 4 telemetry fields", async () => {
    const requests: Array<{ url: string; method: string; headers: Headers; body: string }> = [];
    const answers = [
      {
        dashboard: {
          panels: [],
          uuid: "dash-1",
          slug: "ops",
          title: "Ops",
          description: "",
          folder: "",
          tags: [],
          visibility: "company",
          isBuiltin: false,
          defaultRange: "6h",
          refreshSeconds: 30,
          variables: [],
          version: 1,
          createdAt: "2026-12-31T00:00:00Z",
          updatedAt: "2026-12-31T00:00:00Z",
        },
        policy: { lockedVariables: { service: "api" }, allowRangeChange: false },
      },
      {
        defaultDays: 30,
        effectiveLogsDays: 90,
        effectiveTracesDays: 90,
        enforcementEnabled: true,
        legalHold: false,
        activeAllowances: [],
        upgradeOffers: [],
      },
      {
        data: {
          metric: "http.server.duration",
          kind: "gauge",
          aggregate: "p95",
          start: "2026-12-31T00:00:00Z",
          end: "2026-12-31T01:00:00Z",
          stepSeconds: 60,
          omittedLines: 0,
          lastObservedAt: "2026-12-31T00:59:00Z",
          lines: [],
        },
        count: 0,
        hasMore: false,
        source: "postgres_raw",
      },
      { data: [], count: 0, hasMore: false, source: "postgres_raw" },
      {
        routes: [
          {
            serviceName: "api",
            route: "/api/v1/dashboards",
            telemetryCoverage: "full",
            requestCount: 42,
            serverErrors: 0,
            slowRequests: 1,
          },
        ],
      },
    ];

    const client = new CustdClient({
      baseUrl: "http://localhost:8080",
      getToken: () => "secret-bearer",
      fetch: async (input, init) => {
        const idx = requests.length;
        requests.push({
          url: String(input),
          method: init?.method ?? "GET",
          headers: new Headers(init?.headers),
          body: typeof init?.body === "string" ? init.body : "",
        });
        return new Response(JSON.stringify(answers[idx]), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      },
    });

    const shared = await client.publicReads.sharedDashboard("dsh_public_tok");
    expect(shared.dashboard.slug).toBe("ops");
    expect(requests[0]?.headers.get("X-Dashboard-Share-Token")).toBe("dsh_public_tok");
    expect(requests[0]?.headers.get("Authorization")).toBeNull();

    const retention = await client.admin.retention.getTelemetryRetention("acme");
    expect(retention.effectiveLogsDays).toBe(90);
    expect(requests[1]?.url).toBe("http://localhost:8080/api/v1/companies/acme/telemetry/retention");

    const metric = await client.analytics.queryTelemetryMetric({
      metric: "http.server.duration",
      aggregate: "p95",
      filters: [{ label: "http.route", prefixes: ["/api/"] }],
    });
    expect(metric.data.lastObservedAt).toBe("2026-12-31T00:59:00Z");
    expect(JSON.parse(requests[2]?.body ?? "{}")).toMatchObject({
      aggregate: "p95",
      filters: [{ label: "http.route", prefixes: ["/api/"] }],
    });

    await client.analytics.searchTelemetryLogs({
      environment: "production",
      attributes: { tenant: "acme" },
      attributeIn: { "http.method": ["GET", "POST"] },
      attributePrefixes: { "http.route": "/api/" },
    });
    expect(JSON.parse(requests[3]?.body ?? "{}")).toMatchObject({
      environment: "production",
      attributes: { tenant: "acme" },
      attributeIn: { "http.method": ["GET", "POST"] },
      attributePrefixes: { "http.route": "/api/" },
    });

    const health = await client.analytics.getTelemetryRuntimeHealth({ routes: [{ route: "/api/v1/dashboards" }] });
    expect(health.routes[0]?.requestCount).toBe(42);
  });
});

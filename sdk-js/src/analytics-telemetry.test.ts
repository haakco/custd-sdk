import { describe, expect, it, vi } from "vitest";
import { CustdClient } from "./index";

function analyticsRecording() {
  const fetchImpl = vi.fn<typeof fetch>(async () => Response.json({}));
  const client = new CustdClient({ baseUrl: "http://localhost:8080", getToken: () => "token", fetch: fetchImpl });
  const sentBody = (): unknown => JSON.parse(String(fetchImpl.mock.calls[0]?.[1]?.body));
  return { analytics: client.analytics, fetchImpl, sentBody };
}

const from = "2026-11-20T06:00:00Z";
const to = "2026-11-20T07:00:00Z";

describe("telemetry searches", () => {
  it("sends every trace filter under the service's field names", async () => {
    const { analytics, sentBody } = analyticsRecording();
    await analytics.searchTelemetryTraces({
      serviceName: "api",
      httpRoute: "/cases",
      minDurationMs: 0,
      errorsOnly: false,
      from,
      to,
      limit: 10,
      cursor: "c",
    });
    expect(sentBody()).toEqual({
      ServiceName: "api",
      HTTPRoute: "/cases",
      MinDurationMS: 0,
      ErrorsOnly: false,
      From: from,
      To: to,
      Limit: 10,
      Cursor: "c",
    });
  });

  it("sends every log filter under the service's field names", async () => {
    const { analytics, sentBody } = analyticsRecording();
    await analytics.searchTelemetryLogs({
      serviceName: "api",
      severity: "error",
      traceId: "t",
      route: "/cases",
      contains: "timeout",
      from,
      to,
      limit: 10,
      cursor: "c",
    });
    expect(sentBody()).toEqual({
      ServiceName: "api",
      Severity: "error",
      TraceID: "t",
      Route: "/cases",
      Contains: "timeout",
      From: from,
      To: to,
      Limit: 10,
      Cursor: "c",
    });
  });

  it("sends the log context window under the service's field names", async () => {
    const { analytics, sentBody } = analyticsRecording();
    await analytics.getTelemetryLogContext({
      serviceName: "api",
      traceId: "t",
      anchor: from,
      windowNanoseconds: 60_000_000_000,
      limit: 10,
    });
    expect(sentBody()).toEqual({
      ServiceName: "api",
      TraceID: "t",
      Anchor: from,
      Window: 60_000_000_000,
      Limit: 10,
    });
  });

  it("sends every incident anchor under the service's field names", async () => {
    const { analytics, sentBody } = analyticsRecording();
    await analytics.getTelemetryIncidentContext({
      traceId: "t",
      issueUuid: "i",
      siteUuid: "s",
      service: "api",
      route: "/cases",
      from,
      to,
    });
    expect(sentBody()).toEqual({
      TraceID: "t",
      IssueUUID: "i",
      SiteUUID: "s",
      Service: "api",
      Route: "/cases",
      From: from,
      To: to,
    });
  });

  it("omits what the caller leaves out, in a body and in a query", async () => {
    const { analytics, fetchImpl, sentBody } = analyticsRecording();
    await analytics.searchTelemetryTraces();
    await analytics.getTelemetryRuntimeHealth();
    expect(sentBody()).toEqual({});
    expect(String(fetchImpl.mock.calls[1]?.[0])).toBe("http://localhost:8080/api/v1/telemetry/health");
  });
});

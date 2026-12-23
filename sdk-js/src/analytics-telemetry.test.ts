import { describe, expect, it, vi } from "vitest";
import { CustdClient } from "./index";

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
    await analytics.getTelemetryRuntimeHealth();
    expect(sentBody()).toEqual({});
    expect(String(fetchImpl.mock.calls[1]?.[0])).toBe("http://localhost:8080/api/v1/telemetry/health");
  });
});

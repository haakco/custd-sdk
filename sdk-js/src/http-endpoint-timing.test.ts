import { describe, expect, it, vi } from "vitest";
import fixture from "../../contract-fixtures/http-endpoint-timing.json";
import {
  CustdClient,
  createEndpointTimingMiddleware,
  createHttpEndpointTimingEvent,
  HTTP_ENDPOINT_TIMING_EVENT_TYPE_SLUG,
  HTTP_ENDPOINT_TIMING_MAX_ROUTE_LENGTH,
  HTTP_ENDPOINT_TIMING_SCHEMA_VERSION,
  sanitizeEndpointTimingRoute,
  statusClassFromHttpStatus,
  validateEvent,
} from "./index";

describe("http-endpoint-timing", () => {
  it("builds valid envelopes matching the shared contract fixture", () => {
    for (const tc of [fixture.valid, fixture.minimal]) {
      const event = createHttpEndpointTimingEvent(tc.input);
      expect(event.eventTypeSlug).toBe(HTTP_ENDPOINT_TIMING_EVENT_TYPE_SLUG);
      expect(event.schemaVersion).toBe(HTTP_ENDPOINT_TIMING_SCHEMA_VERSION);
      expect(event.context.device.type).toBe("server");
      expect(event.companySlug).toBe("companySlug" in tc.input ? tc.input.companySlug : undefined);
      expect(event.payload).toEqual(tc.expectedPayload);
      validateEvent({
        ...event,
        eventUuid: "01957abc-0000-0000-0000-000000000001",
        sessionId: "01957abc-0000-0000-0000-000000000002",
        anonymousId: "01957abc-0000-0000-0000-000000000003",
      });
    }

    for (const row of fixture.routeNormalization) {
      expect(sanitizeEndpointTimingRoute(row.raw)).toBe(row.expected);
    }

    const bounded = sanitizeEndpointTimingRoute(`/${"a".repeat(300)}`);
    expect(bounded).toHaveLength(HTTP_ENDPOINT_TIMING_MAX_ROUTE_LENGTH);

    for (const row of fixture.statusClasses) {
      expect(statusClassFromHttpStatus(row.statusCode)).toBe(row.expected);
    }

    for (const rejected of fixture.rejected) {
      expect(() => createHttpEndpointTimingEvent(rejected.input)).toThrow();
    }
  });

  it("middleware records Express-style route templates and fails open when route is absent", async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ success: true }), { status: 202 }));
    const client = new CustdClient({
      baseUrl: "http://localhost:8080",
      getToken: () => "test-key",
      environment: "production",
      fetch: fetchMock as unknown as typeof fetch,
      queue: { enabled: false },
    });

    const middleware = createEndpointTimingMiddleware({
      client,
      companySlug: "acme",
      service: "orders-api",
      getDbMetrics: () => ({ dbQueries: 2, dbDurationMs: 14, slowestQueryMs: 9 }),
    });

    const listeners = new Map<string, () => void>();
    middleware(
      { method: "post", route: { path: "/api/v1/orders/:id" } },
      {
        statusCode: 201,
        once: (event, fn) => {
          listeners.set(event, fn);
        },
      },
      () => undefined,
    );
    listeners.get("finish")?.();
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));

    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    const sent = JSON.parse(String(init.body));
    expect(sent.eventTypeSlug).toBe(HTTP_ENDPOINT_TIMING_EVENT_TYPE_SLUG);
    expect(sent.labels["custd.environment"]).toBe("production");
    expect(sent.payload).toMatchObject({
      service: "orders-api",
      method: "POST",
      route: "/api/v1/orders/:id",
      statusClass: "2xx",
      dbQueries: 2,
      dbDurationMs: 14,
      slowestQueryMs: 9,
    });

    // Missing route template fails open without sending raw request URLs.
    const unmatchedListeners = new Map<string, () => void>();
    middleware(
      { method: "get", url: "/raw/123?secret=1" },
      {
        statusCode: 404,
        once: (event, fn) => {
          unmatchedListeners.set(event, fn);
        },
      },
      () => undefined,
    );
    unmatchedListeners.get("finish")?.();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

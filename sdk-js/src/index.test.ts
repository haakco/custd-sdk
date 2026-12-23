import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  CustdClient,
  CustdProblemError,
  CustdRequestError,
  createDogfoodEvent,
  type EventEnvelope,
  MemoryQueueStorage,
  type ProblemDetails,
  type ProvisionedProducerCredentials,
  redactedProvisionedProducer,
  validateEvent,
} from "./index";
import { SDK_VERSION } from "./version";

function problemResponse(problem: ProblemDetails): Response {
  return new Response(JSON.stringify(problem), {
    status: problem.status,
    headers: { "Content-Type": "application/problem+json" },
  });
}

const baseEvent: EventEnvelope = {
  eventUuid: "evt-1",
  eventTypeSlug: "page-view",
  schemaVersion: "1.0.0",
  timestamp: new Date().toISOString(),
  sessionId: "sess-1",
  anonymousId: "anon-1",
  companySlug: "test-company",
  context: { device: { type: "desktop" } },
  payload: { foo: "bar" },
};

beforeEach(() => {
  vi.restoreAllMocks();
});

describe("validateEvent", () => {
  it("throws on missing device type", () => {
    expect(() =>
      validateEvent({
        ...baseEvent,
        context: { ...baseEvent.context, device: { type: "" } },
      }),
    ).toThrow(/context.device.type/);
  });

  it("accepts the canonical valid fixture", async () => {
    const event = await loadFixture("valid-event.json");

    expect(() => validateEvent(event)).not.toThrow();
  });

  it("rejects the canonical missing-device-type fixture", async () => {
    const event = await loadFixture("invalid-missing-device-type.json");

    expect(() => validateEvent(event)).toThrow(/context.device.type/);
  });

  it("accepts the canonical fixture without a company slug", async () => {
    const event = await loadFixture("valid-without-company-slug.json");

    expect(() => validateEvent(event)).not.toThrow();
  });

  it("accepts the canonical dogfood fixture", async () => {
    const event = await loadFixture("valid-dogfood-event.json");

    expect(() => validateEvent(event)).not.toThrow();
  });

  it("accepts the canonical labelled fixture", async () => {
    const event = await loadFixture("valid-labelled-event.json");
    expect(() => validateEvent(event)).not.toThrow();
  });

  it.each([
    ["too many", Object.fromEntries(Array.from({ length: 17 }, (_, i) => [`app.key${i}`, "ok"]))],
    ["invalid key", { "App Plan": "paid" }],
    ["long key", { [`a.${"b".repeat(63)}`]: "paid" }],
    ["reserved key", { "custd.internal": "reserved" }],
    ["empty value", { "app.plan": "" }],
    ["untrimmed value", { "app.plan": " paid " }],
    ["long value", { "app.plan": "é".repeat(65) }],
  ])("rejects %s labels", (_name, labels) => {
    expect(() => validateEvent({ ...baseEvent, labels })).toThrow(/labels/);
  });

  it("rejects server-owned accepted-event fields", () => {
    const event = { ...baseEvent, resolvedLabels: [], vocabularyFingerprint: "server" } as unknown as EventEnvelope;
    expect(() => validateEvent(event)).toThrow(/server-owned/);
  });
});

describe("createDogfoodEvent", () => {
  it("builds the canonical dogfood event shape", () => {
    const event = createDogfoodEvent({
      eventTypeSlug: "dogfood.producer.metric",
      schemaVersion: "1.0.0",
      companySlug: "haakco",
      sourceSystem: "vorrent",
      sourceCompany: "haakco",
      environment: "production",
      correlationId: "run-123",
      payload: {
        metric: "media_cache.queue_depth",
        value: 7,
        token: "secret",
        sourceSystem: "wrong",
      },
    });

    expect(event.companySlug).toBe("haakco");
    expect(event.context.device.type).toBe("server");
    expect(event.payload).toMatchObject({
      sourceSystem: "vorrent",
      sourceCompany: "haakco",
      environment: "production",
      schemaVersion: "1.0.0",
      correlationId: "run-123",
      metric: "media_cache.queue_depth",
      value: 7,
    });
    expect(event.payload.token).toBeUndefined();
  });

  it("leaves out a missing company slug", () => {
    const event = createDogfoodEvent({
      eventTypeSlug: "dogfood.producer.metric",
      schemaVersion: "1.0.0",
      sourceSystem: "vorrent",
      sourceCompany: "haakco",
      environment: "production",
    });
    expect(JSON.parse(JSON.stringify(event))).not.toHaveProperty("companySlug");
  });

  it("throws on dropped dogfood payload keys when strict mode is enabled", () => {
    expect(() =>
      createDogfoodEvent({
        eventTypeSlug: "dogfood.producer.metric",
        schemaVersion: "1.0.0",
        companySlug: "haakco",
        sourceSystem: "vorrent",
        sourceCompany: "haakco",
        environment: "production",
        strictPayloadKeys: true,
        payload: {
          metric: "queue_depth",
          nested: { environment: "wrong" },
          token: "secret",
        },
      }),
    ).toThrow(/dropped dogfood payload keys: nested.environment, token/);
  });
});

describe("CustdClient", () => {
  it("preserves canonical reporting availability from RFC 9457 problems", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      problemResponse({
        type: "https://custd.example/problems/unavailable",
        title: "Service Unavailable",
        status: 503,
        code: "reporting_unavailable",
        retryability: "bounded",
        nextAction: { action: "retry", maxRetries: 2 },
      }),
    );
    const client = new CustdClient({
      baseUrl: "http://localhost:8080",
      getToken: () => "token",
      fetch: fetchMock,
      retry: { maxAttempts: 1 },
    });

    const error = await client.reporting.query({ template: "activity", metrics: ["events"], rangeDays: 7 }).then(
      () => null,
      (reason: unknown) => reason,
    );

    expect(error).toBeInstanceOf(CustdRequestError);
    expect(error).toMatchObject({
      status: 503,
      code: "reporting_unavailable",
      retryability: "bounded",
      nextAction: { action: "retry", maxRetries: 2 },
      unavailable: true,
    });
  });

  it("classifies an unreachable reporting transport without message matching", async () => {
    const cause = new TypeError("fetch failed");
    const client = new CustdClient({
      baseUrl: "http://localhost:8080",
      getToken: () => "token",
      fetch: vi.fn().mockRejectedValue(cause),
      retry: { maxAttempts: 1 },
    });

    const error = await client.reporting.query({ template: "activity", metrics: ["events"], rangeDays: 7 }).then(
      () => null,
      (reason: unknown) => reason as CustdRequestError,
    );

    expect(error).toBeInstanceOf(CustdRequestError);
    expect(error).toMatchObject({ status: null, code: "transport_unavailable", unavailable: true });
    expect((error as CustdRequestError).cause).toBe(cause);
  });

  it("preserves an intentional reporting abort", async () => {
    const abort = new DOMException("aborted", "AbortError");
    const client = new CustdClient({
      baseUrl: "http://localhost:8080",
      getToken: () => "token",
      fetch: vi.fn().mockRejectedValue(abort),
      retry: { maxAttempts: 1 },
    });

    await expect(client.reporting.query({ template: "activity", metrics: ["events"], rangeDays: 7 })).rejects.toBe(
      abort,
    );
  });
  it("generates missing envelope identities before sending", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response("", { status: 202 }));
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const client = new CustdClient({
      baseUrl: "http://localhost:8080",
      getToken: () => "token",
      retry: { maxAttempts: 1 },
    });

    const { eventUuid: _eventUuid, sessionId: _sessionId, anonymousId: _anonymousId, ...event } = baseEvent;
    await client.ingestEvent(event);

    expect(fetchMock.mock.calls[0][0]).toBe("http://localhost:8080/api/v1/events");
    const sent = JSON.parse(fetchMock.mock.calls[0][1].body as string);
    expect(sent.eventUuid).toMatch(/[0-9a-f-]{36}/);
    expect(sent.sessionId).toMatch(/[0-9a-f-]{36}/);
    expect(sent.anonymousId).toMatch(/[0-9a-f-]{36}/);
  });

  it("retries on retryable status", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response("", { status: 503 }))
      .mockResolvedValueOnce(new Response("", { status: 202 }));
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const client = new CustdClient({
      baseUrl: "http://localhost:8080",
      getToken: () => "token",
      retry: { maxAttempts: 2, baseDelayMs: 0, maxDelayMs: 0, jitter: 0 },
    });

    await client.ingestEvent(baseEvent);

    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("batches events and flushes when maxBatchSize is reached", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ success: true }), { status: 202 }));
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const client = new CustdClient({
      baseUrl: "http://localhost:8080",
      getToken: () => "token",
      batch: { maxBatchSize: 2 },
      queue: { enabled: true },
      retry: { maxAttempts: 1 },
    });

    await client.track({ ...baseEvent, eventUuid: "evt-1", labels: { "app.plan": "paid" } });
    await client.track({ ...baseEvent, eventUuid: "evt-2" });
    await client.flush();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe("http://localhost:8080/api/v1/events/batch");
    expect(JSON.parse(fetchMock.mock.calls[0][1].body as string).events).toHaveLength(2);
    expect(JSON.parse(fetchMock.mock.calls[0][1].body as string).events[0].labels).toEqual({ "app.plan": "paid" });
  });

  it("names the rejected events when a batch partially fails", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          success: false,
          results: [
            { eventUuid: "evt-ok", success: true, status: 202 },
            {
              eventUuid: "evt-bad",
              success: false,
              status: 400,
              error: {
                type: "validation-failed",
                title: "Validation Failed",
                status: 400,
                detail: "payload.value is required",
              },
            },
          ],
        }),
        { status: 202, headers: { "Content-Type": "application/json" } },
      ),
    );
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const client = new CustdClient({
      baseUrl: "http://localhost:8080",
      getToken: () => "token",
      batch: { maxBatchSize: 10 },
      queue: { enabled: true },
      retry: { maxAttempts: 1 },
    });

    await client.track({ ...baseEvent, eventUuid: "evt-ok" });
    await client.track({ ...baseEvent, eventUuid: "evt-bad" });

    const error = await client.flush().then(
      () => null,
      (e: unknown) => e as CustdProblemError,
    );
    expect(error).toBeInstanceOf(CustdProblemError);
    expect(error?.message).toMatch(
      /batch rejected 1 of 2 event\(s\):.*evt-bad \[status 400\] payload\.value is required/,
    );
    expect(error?.message).not.toContain("evt-ok");
    expect(error?.failures).toHaveLength(1);
    expect(error?.failures[0].eventUuid).toBe("evt-bad");
    expect(error?.failures[0].error?.title).toBe("Validation Failed");
  });

  it("surfaces a per-event failure even when the batch envelope omits success:false", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          results: [
            { eventUuid: "evt-ok", success: true, status: 202 },
            { eventUuid: "evt-bad", success: false, status: 422 },
          ],
        }),
        { status: 202, headers: { "Content-Type": "application/json" } },
      ),
    );
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const client = new CustdClient({
      baseUrl: "http://localhost:8080",
      getToken: () => "token",
      batch: { maxBatchSize: 10 },
      queue: { enabled: true },
      retry: { maxAttempts: 1 },
    });

    await client.track({ ...baseEvent, eventUuid: "evt-ok" });
    await client.track({ ...baseEvent, eventUuid: "evt-bad" });

    const error = await client.flush().then(
      () => null,
      (e: unknown) => e as CustdProblemError,
    );
    expect(error).toBeInstanceOf(CustdProblemError);
    expect(error?.message).toMatch(/batch rejected 1 of 2 event\(s\):.*evt-bad \[status 422\]/);
  });

  it("decodes an RFC 9457 problem body when the whole batch is rejected", async () => {
    const problem: ProblemDetails = {
      type: "rate-limited",
      title: "Too Many Requests",
      status: 400,
      detail: "tenant ingest quota exceeded",
      code: "quota_exceeded",
      instance: "/api/v1/events/batch",
      traceId: "trace-abc",
      fields: { batch: "too large" },
    };
    const fetchMock = vi.fn().mockResolvedValue(problemResponse(problem));
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const client = new CustdClient({
      baseUrl: "http://localhost:8080",
      getToken: () => "token",
      batch: { maxBatchSize: 10 },
      queue: { enabled: true },
      retry: { maxAttempts: 1 },
    });

    await client.track({ ...baseEvent, eventUuid: "evt-1" });

    const error = await client.flush().then(
      () => null,
      (e: unknown) => e as CustdProblemError,
    );
    expect(error).toBeInstanceOf(CustdProblemError);
    expect(error?.problem?.title).toBe("Too Many Requests");
    expect(error?.problem?.code).toBe("quota_exceeded");
    expect(error?.problem?.traceId).toBe("trace-abc");
    expect(error?.problem?.fields?.batch).toBe("too large");
    expect(error?.message).toMatch(/tenant ingest quota exceeded/);
  });

  it("decodes an RFC 9457 problem body when a single event is rejected", async () => {
    const problem: ProblemDetails = {
      type: "schema-mismatch",
      title: "Unprocessable Entity",
      status: 422,
      detail: "unknown event type",
    };
    const fetchMock = vi.fn().mockResolvedValue(problemResponse(problem));
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const client = new CustdClient({
      baseUrl: "http://localhost:8080",
      getToken: () => "token",
      retry: { maxAttempts: 1 },
    });

    const error = await client.ingestEvent(baseEvent).then(
      () => null,
      (e: unknown) => e as CustdProblemError,
    );
    expect(error).toBeInstanceOf(CustdProblemError);
    expect(error?.problem?.status).toBe(422);
    expect(error?.message).toMatch(/unknown event type/);
  });

  it("gzip-compresses the batch body when it meets the threshold", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ success: true }), { status: 202 }));
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const client = new CustdClient({
      baseUrl: "http://localhost:8080",
      getToken: () => "token",
      batch: { maxBatchSize: 1 },
      queue: { enabled: true },
      retry: { maxAttempts: 1 },
      compression: { thresholdBytes: 1 },
    });

    await client.track({ ...baseEvent, eventUuid: "evt-1" });
    await client.flush();

    const init = fetchMock.mock.calls[0][1] as RequestInit & { headers: Record<string, string> };
    expect(init.headers["Content-Encoding"]).toBe("gzip");
    expect(init.headers["Content-Type"]).toBe("application/json");

    const decoded = await gunzip(init.body as Uint8Array);
    expect(JSON.parse(decoded).events).toHaveLength(1);
    expect(JSON.parse(decoded).events[0].eventUuid).toBe("evt-1");
  });

  it("identifies the released SDK version on every request", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ success: true }), { status: 202 }));
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const client = new CustdClient({
      baseUrl: "http://localhost:8080",
      getToken: () => "token",
      batch: { maxBatchSize: 1 },
      queue: { enabled: true },
      retry: { maxAttempts: 1 },
    });

    await client.track({ ...baseEvent, eventUuid: "evt-identity" });
    await client.flush();

    const init = fetchMock.mock.calls[0][1] as RequestInit & { headers: Record<string, string> };
    expect(init.headers["X-Custd-Sdk"]).toBe(`js/${SDK_VERSION}`);
  });

  it("sends the raw batch body when below the threshold", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ success: true }), { status: 202 }));
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const client = new CustdClient({
      baseUrl: "http://localhost:8080",
      getToken: () => "token",
      batch: { maxBatchSize: 1 },
      queue: { enabled: true },
      retry: { maxAttempts: 1 },
      compression: { thresholdBytes: 1_000_000 },
    });

    await client.track({ ...baseEvent, eventUuid: "evt-1" });
    await client.flush();

    const init = fetchMock.mock.calls[0][1] as RequestInit & { headers: Record<string, string> };
    expect(init.headers["Content-Encoding"]).toBeUndefined();
    expect(JSON.parse(init.body as string).events).toHaveLength(1);
  });

  it("never compresses when compression is disabled", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ success: true }), { status: 202 }));
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const client = new CustdClient({
      baseUrl: "http://localhost:8080",
      getToken: () => "token",
      batch: { maxBatchSize: 1 },
      queue: { enabled: true },
      retry: { maxAttempts: 1 },
      compression: { enabled: false, thresholdBytes: 1 },
    });

    await client.track({ ...baseEvent, eventUuid: "evt-1" });
    await client.flush();

    const init = fetchMock.mock.calls[0][1] as RequestInit & { headers: Record<string, string> };
    expect(init.headers["Content-Encoding"]).toBeUndefined();
    expect(JSON.parse(init.body as string).events).toHaveLength(1);
  });

  it("requeues and reports failed flushes", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response("", { status: 503 }));
    globalThis.fetch = fetchMock as unknown as typeof fetch;
    const storage = new MemoryQueueStorage();

    const client = new CustdClient({
      baseUrl: "http://localhost:8080",
      getToken: () => "token",
      batch: { maxBatchSize: 10 },
      queue: { enabled: true, storage },
      retry: { maxAttempts: 1 },
    });

    await client.track(baseEvent);

    await expect(client.flush()).rejects.toThrow(/retryable status 503/);
    expect(storage.load()).toHaveLength(1);
    expect(storage.load()[0].eventUuid).toBe(baseEvent.eventUuid);
  });

  it("uses OAuth2 producer credentials for bearer auth", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ access_token: "oauth-token", expires_in: 300 }), { status: 200 }),
      )
      .mockResolvedValueOnce(new Response("", { status: 202 }));
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const client = new CustdClient({
      baseUrl: "http://localhost:8080",
      oauth: {
        clientId: "producer",
        clientSecret: "secret",
        tokenUrl: "http://localhost:4444/oauth2/token",
        audience: "custd",
        scopes: ["events.write"],
      },
      retry: { maxAttempts: 1 },
    });

    await client.ingestEvent(baseEvent);

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[0][0]).toBe("http://localhost:4444/oauth2/token");
    expect(fetchMock.mock.calls[0][1]?.headers).toMatchObject({
      Authorization: "Basic cHJvZHVjZXI6c2VjcmV0",
    });
    const tokenBody = new URLSearchParams(String(fetchMock.mock.calls[0][1]?.body ?? ""));
    expect(tokenBody.has("client_id")).toBe(false);
    expect(tokenBody.has("client_secret")).toBe(false);
    expect(fetchMock.mock.calls[1][1].headers.Authorization).toBe("Bearer oauth-token");
  });

  it("classifies OAuth token rejection as unavailable without parsing its response", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response("invalid client", { status: 401 }));
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const client = new CustdClient({
      baseUrl: "http://localhost:8080",
      oauth: {
        clientId: "producer",
        clientSecret: "secret",
        tokenUrl: "http://localhost:4444/oauth2/token",
        audience: "custd",
        scopes: ["reporting.read"],
      },
      retry: { maxAttempts: 1 },
    });

    const error = await client.reporting.query({ template: "activity", metrics: ["events"], rangeDays: 7 }).then(
      () => null,
      (reason: unknown) => reason,
    );

    expect(error).toBeInstanceOf(CustdRequestError);
    expect(error).toMatchObject({
      status: 401,
      code: "oauth_unavailable",
      retryability: "none",
      nextAction: { action: "none" },
      unavailable: true,
    });
  });

  it("normalizes a structured OAuth token error code while preserving its problem", async () => {
    const problem: ProblemDetails = {
      type: "https://custd.example/problems/oauth",
      title: "OAuth client rejected",
      status: 401,
      code: "invalid_client",
      detail: "The OAuth client is not recognized",
      traceId: "trace-123",
      retryability: "none",
      nextAction: { action: "none" },
    };
    const fetchMock = vi.fn().mockResolvedValue(problemResponse(problem));
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const client = new CustdClient({
      baseUrl: "http://localhost:8080",
      oauth: {
        clientId: "producer",
        clientSecret: "secret",
        tokenUrl: "http://localhost:4444/oauth2/token",
      },
      retry: { maxAttempts: 1 },
    });

    const error = await client.reporting.query({ template: "activity", metrics: ["events"], rangeDays: 7 }).then(
      () => null,
      (reason: unknown) => reason as CustdRequestError,
    );

    expect(error).toBeInstanceOf(CustdRequestError);
    expect(error).toMatchObject({ status: 401, code: "oauth_unavailable", problem });
    expect((error as CustdRequestError).problem).toEqual(problem);
  });

  it("classifies OAuth token transport failures as unavailable", async () => {
    const cause = new TypeError("fetch failed");
    const fetchMock = vi.fn().mockRejectedValue(cause);
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const client = new CustdClient({
      baseUrl: "http://localhost:8080",
      oauth: {
        clientId: "producer",
        clientSecret: "secret",
        tokenUrl: "http://localhost:4444/oauth2/token",
      },
      retry: { maxAttempts: 1 },
    });

    const error = await client.reporting.query({ template: "activity", metrics: ["events"], rangeDays: 7 }).then(
      () => null,
      (reason: unknown) => reason as CustdRequestError,
    );

    expect(error).toBeInstanceOf(CustdRequestError);
    expect(error).toMatchObject({
      status: null,
      code: "oauth_unavailable",
      retryability: "bounded",
      nextAction: { action: "retry", maxRetries: 1 },
      unavailable: true,
    });
    expect((error as CustdRequestError).cause).toBe(cause);
  });

  it("classifies malformed JSON from a successful OAuth token response as unavailable", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response("{", { status: 200 }));
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const client = new CustdClient({
      baseUrl: "http://localhost:8080",
      oauth: {
        clientId: "producer",
        clientSecret: "secret",
        tokenUrl: "http://localhost:4444/oauth2/token",
      },
      retry: { maxAttempts: 1 },
    });

    const error = await client.reporting.query({ template: "activity", metrics: ["events"], rangeDays: 7 }).then(
      () => null,
      (reason: unknown) => reason as CustdRequestError,
    );

    expect(error).toBeInstanceOf(CustdRequestError);
    expect(error).toMatchObject({
      status: 200,
      code: "oauth_unavailable",
      retryability: "bounded",
      nextAction: { action: "retry", maxRetries: 1 },
      unavailable: true,
    });
    expect((error as CustdRequestError).cause).toBeInstanceOf(Error);
  });

  it("classifies a blank OAuth access token as unavailable", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ access_token: "   " }), { status: 200 }));
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const client = new CustdClient({
      baseUrl: "http://localhost:8080",
      oauth: {
        clientId: "producer",
        clientSecret: "secret",
        tokenUrl: "http://localhost:4444/oauth2/token",
      },
      retry: { maxAttempts: 1 },
    });

    const error = await client.reporting.query({ template: "activity", metrics: ["events"], rangeDays: 7 }).then(
      () => null,
      (reason: unknown) => reason as CustdRequestError,
    );

    expect(error).toBeInstanceOf(CustdRequestError);
    expect(error).toMatchObject({ status: 200, code: "oauth_unavailable", unavailable: true });
    expect((error as CustdRequestError).cause).toMatchObject({ message: "custd: token response missing access_token" });
  });

  it("passes through an OAuth token AbortError unchanged", async () => {
    const abort = new DOMException("aborted", "AbortError");
    const fetchMock = vi.fn().mockRejectedValue(abort);
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const client = new CustdClient({
      baseUrl: "http://localhost:8080",
      oauth: {
        clientId: "producer",
        clientSecret: "secret",
        tokenUrl: "http://localhost:4444/oauth2/token",
      },
      retry: { maxAttempts: 1 },
    });

    await expect(client.reporting.query({ template: "activity", metrics: ["events"], rangeDays: 7 })).rejects.toBe(
      abort,
    );
  });

  it("rejects plaintext non-local URLs", () => {
    expect(
      () =>
        new CustdClient({
          baseUrl: "http://custd.example.com",
          getToken: () => "token",
        }),
    ).toThrow(/baseUrl must use https/);

    expect(
      () =>
        new CustdClient({
          baseUrl: "https://custd.example.com",
          oauth: {
            clientId: "producer",
            clientSecret: "secret",
            tokenUrl: "http://auth.example.com/oauth2/token",
          },
        }),
    ).toThrow(/tokenUrl must use https/);
  });

  it("allows plaintext localhost URLs", () => {
    expect(
      () =>
        new CustdClient({
          baseUrl: "http://localhost:8080",
          oauth: {
            clientId: "producer",
            clientSecret: "secret",
            tokenUrl: "http://127.0.0.1:4444/oauth2/token",
          },
        }),
    ).not.toThrow();
  });

  it("allows plaintext Docker host gateway URLs for local container development", () => {
    expect(
      () =>
        new CustdClient({
          baseUrl: "http://host.docker.internal:4456",
          oauth: {
            clientId: "producer",
            clientSecret: "secret",
            tokenUrl: "http://host.docker.internal:4444/oauth2/token",
          },
        }),
    ).not.toThrow();
  });
});

function loadFixture(name: string): EventEnvelope {
  const url = new URL(`../../contract-fixtures/${name}`, import.meta.url);
  return JSON.parse(readFileSync(url, "utf8")) as EventEnvelope;
}

async function gunzip(bytes: Uint8Array): Promise<string> {
  const stream = new Blob([bytes as BlobPart]).stream().pipeThrough(new DecompressionStream("gzip"));
  return new Response(stream).text();
}

function loadProvisionedProducerFixture(name: string): ProvisionedProducerCredentials {
  const url = new URL(`../../contract-fixtures/${name}`, import.meta.url);
  return JSON.parse(readFileSync(url, "utf8")) as ProvisionedProducerCredentials;
}

describe("fromProvisionedProducer", () => {
  it("creates a client from the provisioned bundle with no manual mapping", () => {
    const credentials = loadProvisionedProducerFixture("valid-provisioned-producer.json");
    const client = CustdClient.fromProvisionedProducer(credentials);
    expect(client).toBeInstanceOf(CustdClient);
  });

  it("rejects a bundle missing the client secret", () => {
    const credentials = loadProvisionedProducerFixture("invalid-provisioned-producer-missing-secret.json");
    expect(() => CustdClient.fromProvisionedProducer(credentials)).toThrow(/client secret/);
  });

  it("redacts the secret for dashboards", () => {
    const credentials = loadProvisionedProducerFixture("valid-provisioned-producer.json");
    const redacted = redactedProvisionedProducer(credentials);
    expect(redacted.clientId).toBe(credentials.clientId);
    expect(JSON.stringify(redacted)).not.toContain(credentials.clientSecret);
    expect(JSON.stringify(redacted)).not.toContain("clientSecret");
  });
});

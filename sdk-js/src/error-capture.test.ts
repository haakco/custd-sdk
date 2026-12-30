import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import {
  createErrorCaptureClientFromEnv,
  createErrorCaptureEvent,
  ErrorCaptureClient,
  hashUserKey,
  installBrowserErrorCapture,
  installNativeErrorCapture,
  installNativeUnhandledRejectionCapture,
} from "./error-capture.js";
import { createEventId } from "./index.js";

const config = {
  baseUrl: "https://errors.example.test",
  writeKey: `site_pk_${"a".repeat(48)}`,
  environment: "test",
  release: "awthy@1.0.14",
};

function readFixture(name: string) {
  return JSON.parse(readFileSync(new URL(`../../contract-fixtures/${name}`, import.meta.url), "utf8"));
}

function sentEvent(send: { mock: { calls: Parameters<typeof fetch>[] } }, call: number) {
  return JSON.parse(String(send.mock.calls[call][1]?.body).split("\n")[2]);
}

async function scrubbed(message: string): Promise<string> {
  const send = vi.fn<typeof fetch>().mockResolvedValue(new Response(null, { status: 202 }));
  await new ErrorCaptureClient({ ...config, fetch: send, includeErrorMessage: true }).captureMessage({ message });
  return sentEvent(send, 0).message;
}

describe("native error capture", () => {
  it("creates opaque event IDs without native Web Crypto", () => {
    vi.stubGlobal("crypto", undefined);
    try {
      const first = createEventId();
      expect(first).toMatch(/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/u);
      expect(createEventId()).not.toBe(first);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("formats a mobile relay event without crypto or browser globals", () => {
    vi.stubGlobal("crypto", undefined);
    try {
      const error = new TypeError("private title");
      error.stack = [
        "TypeError: private title",
        "    at render (address at index.android.bundle:1:6301494)",
        "    at render (https://private.example/app/(tabs)/%5Bid%5D.tsx?token=do-not-send:1:6301494)",
        "    at render (https://private.example/private/+Page.tsx:12:4)",
      ].join("\n");
      expect(
        createErrorCaptureEvent(
          { error, mode: "unhandled", traceId: "0123456789abcdef".repeat(2), spanId: "0123456789abcdef" },
          { environment: "production", release: "1.0.0" },
        ),
      ).toEqual(
        JSON.parse(readFileSync(new URL("../../contract-fixtures/error-capture-relay.json", import.meta.url), "utf8")),
      );
      expect(() => createErrorCaptureEvent({ error }, { environment: "invalid environment" })).toThrow();
      expect(() => createErrorCaptureEvent({ error }, { environment: "test", eventId: "unsafe" })).toThrow();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("rejects unsafe decoded basenames instead of retaining URL or credential content", () => {
    const error = new Error("private");
    error.stack = [
      "Error: private",
      ...["%2Fsecret.tsx", "%5Csecret.tsx", "%3Ftoken.tsx", "%40account.tsx", "%E0%A4%A.tsx"].map(
        (name) => `    at render (https://private.example/private/${name}:1:4)`,
      ),
    ].join("\n");
    expect(createErrorCaptureEvent({ error }, { environment: "test" }).frames).toEqual([]);
  });

  it("keeps signed-32-bit column locations while retaining the line bound", () => {
    const error = new Error("private");
    error.stack = "Error: private\n    at render (address at index.android.bundle:1000001:2147483648)";
    expect(createErrorCaptureEvent({ error }, { environment: "test" }).frames).toEqual([
      { filename: "index.android.bundle", function: "render", lineno: 1000000, colno: 2147483647 },
    ]);
  });

  it.each([
    ["    at Case.close (/app/a.js:1:2)", "Case.close"],
    ["    at async Case.#close (/app/a.js:1:2)", "Case.#close"],
    ["    at new Case (/app/a.js:1:2)", "Case"],
    ["    at Case.close [as shut] (/app/a.js:1:2)", "Case.close"],
    ["close/<@https://shop.example.test/a.js:1:2", "close/<"],
    ["async*close@https://shop.example.test/a.js:1:2", "close"],
    ["    at Object.<anonymous> (/app/a.js:1:2)", undefined],
    ["    at anonymous (address at index.android.bundle:1:2)", undefined],
    ["    at /app/node_modules/@scope/a.js:1:2", undefined],
    ["    at async file:///app/a.js:1:2", undefined],
    ["@https://shop.example.test/a.js:1:2", undefined],
    ["global code@https://shop.example.test/a.js:1:2", undefined],
  ])("reads the function of %s", (line, expected) => {
    const error = new Error("private");
    error.stack = `Error: private\n${line}`;
    const [frame] = createErrorCaptureEvent({ error }, { environment: "test" }).frames;
    expect(frame.lineno).toBe(1);
    expect(frame.function).toBe(expected);
  });

  it("relays a frame's function and own-code mark, and refuses a mark of a wrong type", async () => {
    const send = vi.fn<typeof fetch>().mockImplementation(async () => new Response(null, { status: 202 }));
    const event = readFixture("error-capture-relay.json");
    const frames = [{ filename: "src/case.ts", function: "Case.#close", lineno: 1, in_app: true }];
    const relay = new ErrorCaptureClient({ ...config, fetch: send });
    expect((await relay.captureEvent({ ...event, frames })).outcome).toBe("accepted");
    expect(sentEvent(send, 0).exception.values[0].stacktrace.frames).toEqual(frames);
    const wrong = { ...event, frames: [{ ...frames[0], in_app: "yes" }] };
    expect((await relay.captureEvent(wrong)).outcome).toBe("rejected");
  });

  it("sends the trace an error happened in, and ignores a malformed one", async () => {
    const send = vi.fn<typeof fetch>().mockImplementation(async () => new Response(null, { status: 202 }));
    const client = new ErrorCaptureClient({ ...config, fetch: send });
    const { traceId, spanId, ...event } = readFixture("error-capture-relay.json");
    await client.captureException({ error: new Error("private"), traceId, spanId });
    await client.captureException({ error: new Error("private"), traceId: "user@example.test", spanId });
    await client.captureEvent({ ...event, traceId, spanId });
    expect(sentEvent(send, 0).contexts).toEqual({ trace: { trace_id: traceId, span_id: spanId } });
    expect(sentEvent(send, 1).contexts).toBeUndefined();
    expect(sentEvent(send, 2).contexts).toEqual({ trace: { trace_id: traceId, span_id: spanId } });
    expect((await client.captureEvent({ ...event, traceId: "user@example.test" })).outcome).toBe("rejected");
  });

  const commit = "0a1b".repeat(10);

  it("sends the repository path and commit of an error raised in this process", async () => {
    const send = vi.fn<typeof fetch>().mockImplementation(async () => new Response(null, { status: 202 }));
    const error = new Error("private");
    error.stack = [
      "Error: private",
      "    at work (/workspace/app/src/orders/work.ts:12:4)",
      "    at load (file:///workspace/app/src/load%20er/load.mjs:3:1)",
      "    at main (file:///workspace/app/dist/main.js:5:2)",
      "    at dep (/workspace/app/node_modules/@scope/dep/index.js:6:2)",
      "    at outside (/workspace/app-two/src/other.js:7:2)",
      "    at page (https://shop.example.test/workspace/app/assets/page.js:8:2)",
    ].join("\n");
    const client = new ErrorCaptureClient({
      ...config,
      fetch: send,
      commit,
      repoRoot: "/workspace/app/",
      repoPath: "apps/api",
    });
    await client.captureException({ error, correlationId: "01ARZ3NDEKTSV4RRFFQ69G5FAV" });
    const event = sentEvent(send, 0);
    expect(event.tags).toEqual({ correlation_id: "01ARZ3NDEKTSV4RRFFQ69G5FAV", commit });
    expect(event.exception.values[0].stacktrace.frames).toEqual([
      { filename: "page.js", function: "page", lineno: 8, colno: 2 },
      { filename: "other.js", function: "outside", lineno: 7, colno: 2 },
      { filename: "index.js", function: "dep", lineno: 6, colno: 2, in_app: false },
      { filename: "apps/api/dist/main.js", function: "main", lineno: 5, colno: 2, in_app: true },
      { filename: "load.mjs", function: "load", lineno: 3, colno: 1 },
      { filename: "apps/api/src/orders/work.ts", function: "work", lineno: 12, colno: 4, in_app: true },
    ]);
  });

  it("finds a Windows repository root in plain and file URL locations", async () => {
    const send = vi.fn<typeof fetch>().mockImplementation(async () => new Response(null, { status: 202 }));
    const error = new Error("private");
    error.stack =
      "Error: private\n    at work (C:\\work\\app\\src\\work.ts:12:4)\n    at main (file:///C:/work/app/main.js:5:2)";
    await new ErrorCaptureClient({ ...config, fetch: send, repoRoot: "C:\\work\\app" }).captureException({ error });
    expect(sentEvent(send, 0).exception.values[0].stacktrace.frames).toEqual([
      { filename: "main.js", function: "main", lineno: 5, colno: 2, in_app: true },
      { filename: "src/work.ts", function: "work", lineno: 12, colno: 4, in_app: true },
    ]);
  });

  it.each(["../api", "/api", "api//v1", "my api"])(
    "ignores a malformed commit and repository path %s",
    async (repoPath) => {
      const send = vi.fn<typeof fetch>().mockImplementation(async () => new Response(null, { status: 202 }));
      const error = new Error("private");
      error.stack = "Error: private\n    at work (/workspace/app/src/work.ts:12:4)";
      const client = new ErrorCaptureClient({
        ...config,
        fetch: send,
        commit: "main",
        repoRoot: "/workspace/app",
        repoPath,
      });
      expect((await client.captureException({ error })).outcome).toBe("accepted");
      const event = sentEvent(send, 0);
      expect(event.tags).toBeUndefined();
      expect(event.exception.values[0].stacktrace.frames[0].filename).toBe("src/work.ts");
    },
  );

  it("never gives a relayed event the relay's commit or repository path", async () => {
    const send = vi.fn<typeof fetch>().mockImplementation(async () => new Response(null, { status: 202 }));
    const event = readFixture("error-capture-relay.json");
    await new ErrorCaptureClient({ ...config, fetch: send, commit, repoRoot: "/", repoPath: "api" }).captureEvent(
      event,
    );
    expect(sentEvent(send, 0).tags).toBeUndefined();
    expect(sentEvent(send, 0).exception.values[0].stacktrace.frames).toEqual(event.frames);
  });

  it("chains the native handler despite capture failure and restores only its own handler", async () => {
    const original = vi.fn();
    let handler: (error: unknown, fatal?: boolean) => void = original;
    const errors = {
      getGlobalHandler: () => handler,
      setGlobalHandler: (next: typeof handler) => {
        handler = next;
      },
    };
    const capture = vi.fn().mockRejectedValue(new Error("collector unavailable"));
    const close = installNativeErrorCapture(errors, capture);
    const error = new Error("private");
    handler(error, true);
    expect(capture).toHaveBeenCalledWith({ error, mode: "unhandled" });
    expect(original).toHaveBeenCalledWith(error, true);
    await Promise.resolve();
    close();
    expect(handler).toBe(original);
    const closeAgain = installNativeErrorCapture(errors, () => {
      throw new Error("unavailable");
    });
    expect(() => handler(error)).not.toThrow();
    const replacement = vi.fn();
    handler = replacement;
    closeAgain();
    expect(handler).toBe(replacement);
  });

  it.each([`site_pk_${"a".repeat(48)}`, `site_pk_${"Az_-".repeat(12)}`])(
    "sends only exception types and bounded code locations to Custd's error intake (%s)",
    async (writeKey) => {
      const send = vi.fn<typeof fetch>().mockResolvedValue(new Response('{"id":"accepted"}'));
      const error = new TypeError("password=do-not-send");
      error.stack =
        "TypeError: password=do-not-send\n    at work (https://private.example.test/accounts/secret/worker.js?token=do-not-send:12:4)";
      Object.assign(error, { request: { cookie: "do-not-send" }, user: { email: "private@example.test" } });
      const client = new ErrorCaptureClient({ ...config, writeKey, fetch: send });
      expect(await client.captureException({ error, correlationId: "01ARZ3NDEKTSV4RRFFQ69G5FAV" })).toEqual({
        outcome: "accepted",
        status: 200,
      });
      const [endpoint, request] = send.mock.calls[0];
      expect(endpoint).toBe("https://errors.example.test/api/v1/errors/api/1/envelope/");
      const body = String(request?.body);
      const [header, item, event] = body.split("\n").map((line) => JSON.parse(line));
      expect(header.dsn).toBe(`https://${writeKey}@errors.example.test/api/v1/errors/1`);
      expect(item).toEqual({ type: "event" });
      expect(event.exception.values).toEqual([
        {
          type: "TypeError",
          mechanism: { handled: true },
          stacktrace: { frames: [{ filename: "worker.js", function: "work", lineno: 12, colno: 4 }] },
        },
      ]);
      expect(event.tags).toEqual({ correlation_id: "01ARZ3NDEKTSV4RRFFQ69G5FAV" });
      expect(event.sdk.name).toBe("custd.javascript");
      for (const forbidden of [
        "do-not-send",
        "private.example.test",
        "/accounts/",
        "private@example.test",
        "password",
        '"request"',
      ])
        expect(body).not.toContain(forbidden);
      expect(request).toMatchObject({ credentials: "omit", redirect: "manual", referrerPolicy: "no-referrer" });
    },
  );

  it("retains Hermes and Metro code locations without private paths or messages", async () => {
    const send = vi.fn<typeof fetch>().mockResolvedValue(new Response());
    const error = new Error("private media title");
    error.stack = [
      "Error: private media title",
      "    at render (address at index.android.bundle:1:12345)",
      "render@http://localhost:8081/node_modules/expo-router/entry.bundle?platform=android&token=private:40:8",
      "    at render (/private/account/screens/Player.tsx:20:4)",
    ].join("\n");
    await new ErrorCaptureClient({ ...config, fetch: send }).captureException({ error });
    const event = JSON.parse(String(send.mock.calls[0][1]?.body).split("\n")[2]);
    expect(event.exception.values[0].stacktrace.frames).toEqual([
      { filename: "Player.tsx", function: "render", lineno: 20, colno: 4 },
      { filename: "entry.bundle", function: "render", lineno: 40, colno: 8 },
      { filename: "index.android.bundle", function: "render", lineno: 1, colno: 12345 },
    ]);
    expect(String(send.mock.calls[0][1]?.body)).not.toContain("private");
  });

  it("relays a formatted event with the relay's own Site key, environment and release", async () => {
    const send = vi.fn<typeof fetch>(async () => new Response(null, { status: 200 }));
    const client = new ErrorCaptureClient({ ...config, fetch: send });
    const fixture = JSON.parse(
      readFileSync(new URL("../../contract-fixtures/error-capture-relay.json", import.meta.url), "utf8"),
    );

    await expect(client.captureEvent({ ...fixture, environment: "spoofed" })).resolves.toEqual({
      outcome: "accepted",
      status: 200,
    });
    const [header, , event] = String(send.mock.calls[0][1]?.body)
      .split("\n")
      .map((line) => JSON.parse(line));
    expect(header.dsn).toContain(config.writeKey);
    expect(event).toMatchObject({ platform: "javascript", environment: "test", release: "awthy@1.0.14" });
    expect(event.exception.values[0]).toEqual({
      type: "TypeError",
      mechanism: { handled: false },
      stacktrace: { frames: fixture.frames },
    });
  });

  it("rejects a relayed event with an unknown field or an unsafe value without sending it", async () => {
    const send = vi.fn<typeof fetch>(async () => new Response(null, { status: 200 }));
    const client = new ErrorCaptureClient({ ...config, fetch: send });
    const fixture = JSON.parse(
      readFileSync(new URL("../../contract-fixtures/error-capture-relay.json", import.meta.url), "utf8"),
    );

    for (const change of [
      { details: "private" },
      { message: 42 },
      { message: "x".repeat(1025) },
      { frames: [{ filename: "/srv/app/secret.js", lineno: 1 }] },
      { frames: [{ filename: "a.js", lineno: 1, context: "private" }] },
      { exceptionType: ["TypeError"] },
      { mode: "fatal" },
      { platform: "php" },
    ]) {
      await expect(client.captureEvent({ ...fixture, ...change })).resolves.toEqual({ outcome: "rejected" });
    }
    expect(send).not.toHaveBeenCalled();
  });

  it("isolates transport failures and caps repeated captures", async () => {
    vi.useFakeTimers();
    const send = vi.fn<typeof fetch>().mockRejectedValue(new Error("private provider response"));
    const client = new ErrorCaptureClient({ ...config, fetch: send });
    for (let attempt = 0; attempt < 20; attempt += 1)
      expect(await client.captureException({ error: new Error("secret") })).toMatchObject({ outcome: "unavailable" });
    expect(await client.captureException({ error: new Error() })).toEqual({ outcome: "limited" });
    expect(send).toHaveBeenCalledTimes(20);
    // Only the 10 that may wait are sent again, 3 times each.
    await vi.runAllTimersAsync();
    expect(send).toHaveBeenCalledTimes(50);
    vi.useRealTimers();
    expect(() => new ErrorCaptureClient({ ...config, baseUrl: "http://remote.example.test" })).toThrow(
      "invalid error capture configuration",
    );
  });

  it("installs an authenticated relay capture adapter without collector credentials", async () => {
    const browser = new EventTarget();
    vi.stubGlobal("window", browser);
    try {
      const captureException = vi
        .fn<ErrorCaptureClient["captureException"]>()
        .mockResolvedValue({ outcome: "unavailable" });
      const close = installBrowserErrorCapture({ captureException });
      const scriptError = Object.assign(new Event("error"), { error: null });
      browser.dispatchEvent(scriptError);
      expect(captureException).not.toHaveBeenCalled();
      const event = Object.assign(new Event("error"), { error: new Error("private") });
      browser.dispatchEvent(event);
      expect(captureException).toHaveBeenCalledWith({
        error: event.error,
        mode: "unhandled",
        mechanismType: "auto.browser.global_handlers.onerror",
      });
      close();
      browser.dispatchEvent(event);
      expect(captureException).toHaveBeenCalledTimes(1);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("captures unhandled browser failures without taking over the browser outcome, and detaches", async () => {
    const browser = new EventTarget();
    vi.stubGlobal("window", browser);
    try {
      const send = vi.fn<typeof fetch>().mockResolvedValue(new Response());
      const client = new ErrorCaptureClient({ ...config, fetch: send });
      const close = installBrowserErrorCapture(client);
      const event = Object.assign(new Event("unhandledrejection", { cancelable: true }), {
        reason: new Error("secret"),
      });
      browser.dispatchEvent(event);
      await vi.waitFor(() => expect(send).toHaveBeenCalledOnce());
      expect(sentEvent(send, 0).exception.values[0].mechanism).toEqual({
        type: "auto.browser.global_handlers.onunhandledrejection",
        handled: false,
      });
      expect(event.defaultPrevented).toBe(false);
      close();
      browser.dispatchEvent(event);
      expect(send).toHaveBeenCalledOnce();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("refills the 20-capture burst bucket over time (E1f)", async () => {
    let clock = 1_000_000;
    const send = vi.fn<typeof fetch>().mockResolvedValue(new Response(null, { status: 202 }));
    const client = new ErrorCaptureClient({ ...config, fetch: send, now: () => clock, refillPerMinute: 20 });
    for (let i = 0; i < 20; i += 1) {
      expect(await client.captureException({ error: new Error("burst") })).toEqual({
        outcome: "accepted",
        status: 202,
      });
    }
    expect(await client.captureException({ error: new Error("burst") })).toEqual({ outcome: "limited" });
    clock += 6_000;
    expect(await client.captureException({ error: new Error("recovered") })).toEqual({
      outcome: "accepted",
      status: 202,
    });
    expect(send).toHaveBeenCalledTimes(21);
  });

  it("sends exception-less captureMessage envelopes with trace correlation when opted in and accepts repo-relative frames", async () => {
    const send = vi.fn<typeof fetch>().mockResolvedValue(new Response(null, { status: 202 }));
    const client = new ErrorCaptureClient({ ...config, fetch: send, includeErrorMessage: true });
    const traceId = "0123456789abcdef0123456789abcdef";
    const spanId = "0123456789abcdef";
    expect(
      await client.captureMessage({
        message: "checkout retry exhausted",
        level: "warning",
        traceId,
        spanId,
        commit: "abcdef1234567",
        tags: { flow: "checkout" },
        breadcrumbs: [{ category: "http", message: "POST /pay" }],
      }),
    ).toEqual({ outcome: "accepted", status: 202 });
    const event = JSON.parse(String(send.mock.calls[0][1]?.body).split("\n")[2]);
    expect(event.message).toBe("checkout retry exhausted");
    expect(event.exception.values).toEqual([]);
    expect(event.contexts.trace).toEqual({ trace_id: traceId, span_id: spanId });
    expect(event.tags).toEqual({ flow: "checkout", commit: "abcdef1234567" });
    expect(
      await client.captureEvent({
        platform: "javascript",
        exceptionType: "TypeError",
        mode: "handled",
        environment: "test",
        frames: [{ filename: "src/app/checkout.ts", function: "submitOrder", lineno: 42, colno: 7 }],
      }),
    ).toEqual({ outcome: "accepted", status: 202 });
    expect(
      await client.captureEvent({
        platform: "javascript",
        exceptionType: "TypeError",
        mode: "handled",
        environment: "test",
        frames: [{ filename: "../secret/checkout.ts", lineno: 42 }],
      }),
    ).toEqual({ outcome: "rejected" });
  });

  it("captures React Native unhandled promise rejections and disables cleanly", async () => {
    let onUnhandled: ((id: number, error: unknown) => void) | undefined;
    const disable = vi.fn();
    const tracker = {
      enable(options: { allRejections: boolean; onUnhandled: (id: number, error: unknown) => void }) {
        expect(options.allRejections).toBe(true);
        onUnhandled = options.onUnhandled;
      },
      disable,
    };
    const capture = vi.fn().mockRejectedValue(new Error("collector down"));
    const close = installNativeUnhandledRejectionCapture(tracker, capture);
    const err = new Error("rn rejection");
    onUnhandled?.(1, err);
    expect(capture).toHaveBeenCalledWith({ error: err, mode: "unhandled" });
    await Promise.resolve();
    close();
    expect(disable).toHaveBeenCalledOnce();
  });

  it("reads default server env vars and fails fast when CUSTD_ERROR_WRITE_KEY is missing", () => {
    expect(() => createErrorCaptureClientFromEnv({ env: {} })).toThrow("CUSTD_ERROR_WRITE_KEY");
    expect(() => createErrorCaptureClientFromEnv({ env: { CUSTD_ERROR_WRITE_KEY: "   " } })).toThrow(
      "CUSTD_ERROR_WRITE_KEY",
    );
    const key = `site_pk_${"e".repeat(48)}`;
    const client = createErrorCaptureClientFromEnv({
      env: { CUSTD_ERROR_WRITE_KEY: key, CUSTD_API_URL: "https://api.example.test" },
      fetch: vi.fn<typeof fetch>().mockResolvedValue(new Response(null, { status: 202 })),
    });
    expect(client).toBeInstanceOf(ErrorCaptureClient);
    expect(() =>
      createErrorCaptureClientFromEnv({
        env: { CUSTD_ERROR_WRITE_KEY: "bad-key", CUSTD_API_URL: "https://api.example.test" },
      }),
    ).toThrow("invalid error capture configuration");
  });

  it("keeps error messages off by default and scrubs opt-in messages", async () => {
    const send = vi.fn<typeof fetch>().mockResolvedValue(new Response(null, { status: 202 }));
    const raw = `failed for alice@example.test Bearer eyJhbGciOiJIUzI1NiJ9.abc site_pk_${"x".repeat(32)} password=supersecret order 123456789012`;
    const defaultClient = new ErrorCaptureClient({ ...config, fetch: send });
    expect(await defaultClient.captureException({ error: new Error(raw) })).toEqual({
      outcome: "accepted",
      status: 202,
    });
    const defaultBody = String(send.mock.calls[0][1]?.body);
    expect(defaultBody).not.toContain('"value"');
    expect(defaultBody).not.toContain('"message"');
    expect(defaultBody).not.toContain("alice@example.test");

    const optInClient = new ErrorCaptureClient({ ...config, fetch: send, includeErrorMessage: true });
    expect(await optInClient.captureException({ error: new Error(raw) })).toEqual({
      outcome: "accepted",
      status: 202,
    });
    const event = JSON.parse(String(send.mock.calls[1][1]?.body).split("\n")[2]);
    const scrubbed: string = event.exception.values[0].value;
    expect(event.message).toBe(scrubbed);
    for (const forbidden of ["alice@example.test", "eyJhbGciOiJIUzI1NiJ9", "site_pk_", "supersecret", "123456789012"]) {
      expect(scrubbed).not.toContain(forbidden);
    }
    expect(scrubbed).toContain("[email]");
    expect(scrubbed).toContain("[redacted]");
    expect(scrubbed).toContain("[number]");

    expect(await optInClient.captureException({ error: new Error("a".repeat(1500)) })).toEqual({
      outcome: "accepted",
      status: 202,
    });
    const longEvent = JSON.parse(String(send.mock.calls[2][1]?.body).split("\n")[2]);
    expect(longEvent.exception.values[0].value).toHaveLength(1024);
  });

  it("carries a scrubbed message in a formatted event only when opted in", () => {
    const request = { error: new Error("no route to alice@example.test") };
    expect(createErrorCaptureEvent(request, { environment: "test" })).not.toHaveProperty("message");
    const optedIn = { environment: "test", includeErrorMessage: true };
    expect(createErrorCaptureEvent(request, optedIn).message).toBe("no route to [email]");
    expect(createErrorCaptureEvent({ error: new Error("") }, optedIn)).not.toHaveProperty("message");
  });

  it("scrubs a relayed message again and delivers it only when the relay opts in", async () => {
    const send = vi.fn<typeof fetch>().mockImplementation(async () => new Response(null, { status: 202 }));
    const fixture = readFixture("error-capture-relay.json");
    const relayed = { ...fixture, message: "no route to alice@example.test" };

    expect((await new ErrorCaptureClient({ ...config, fetch: send }).captureEvent(relayed)).outcome).toBe("accepted");
    expect(String(send.mock.calls[0][1]?.body)).not.toContain("no route");

    const client = new ErrorCaptureClient({ ...config, fetch: send, includeErrorMessage: true });
    expect((await client.captureEvent(relayed)).outcome).toBe("accepted");
    const event = sentEvent(send, 1);
    expect(event.message).toBe("no route to [email]");
    expect(event.exception.values[0].value).toBe("no route to [email]");

    for (const withoutText of [fixture, { ...fixture, message: "" }]) {
      expect((await client.captureEvent(withoutText)).outcome).toBe("accepted");
      expect(String(send.mock.lastCall?.[1]?.body)).not.toContain('"message"');
    }
    // The limit counts characters, so 1024 emoji from another SDK are accepted.
    expect((await client.captureEvent({ ...fixture, message: "😀".repeat(1024) })).outcome).toBe("accepted");
  });

  it("redacts the shared examples and keeps diagnostic text", async () => {
    const fixture = readFixture("error-message-redaction.json");
    for (const { input, expected } of fixture.redacted) {
      expect(await scrubbed(input)).toBe(expected);
      expect(await scrubbed(expected)).toBe(expected);
    }
    for (const { input, absent } of fixture.secrets) expect(await scrubbed(input)).not.toContain(absent);
    for (const input of fixture.unchanged) expect(await scrubbed(input)).toBe(input);
  });

  it("stays fast on hostile messages", async () => {
    const started = performance.now();
    for (const seed of readFixture("error-message-redaction.json").hostileSeeds) {
      expect(await scrubbed(`start ${seed.repeat(4096)}`)).toMatch(/^start/u);
    }
    expect(performance.now() - started).toBeLessThan(10_000);
  }, 30_000);

  it("never cuts a message through a surrogate pair", async () => {
    expect(await scrubbed(`a${"😀".repeat(1000)}`)).toBe(`a${"😀".repeat(511)}\uFFFD`);
  });

  it("hashes user keys deterministically and validates userKeyHash strictly", async () => {
    const hash = hashUserKey("  alice@example.test  ");
    expect(hash).toBe(hashUserKey("alice@example.test"));
    expect(hash).toMatch(/^[a-f0-9]{64}$/u);
    expect(hash).not.toContain("alice");
    expect(hashUserKey("abc")).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
    expect(() => hashUserKey("   ")).toThrow();

    const send = vi.fn<typeof fetch>().mockResolvedValue(new Response(null, { status: 202 }));
    const client = new ErrorCaptureClient({ ...config, fetch: send, includeErrorMessage: true });
    expect(await client.captureException({ error: new Error("boom"), userKeyHash: "alice@example.test" })).toEqual({
      outcome: "rejected",
    });
    expect(await client.captureMessage({ message: "hi", userKeyHash: "NOTHEX" })).toEqual({ outcome: "rejected" });
    expect(send).not.toHaveBeenCalled();

    expect(await client.captureException({ error: new Error("boom"), userKeyHash: hash })).toEqual({
      outcome: "accepted",
      status: 202,
    });
    const event = JSON.parse(String(send.mock.calls[0][1]?.body).split("\n")[2]);
    expect(event.user).toEqual({ id: hash });
    expect(String(send.mock.calls[0][1]?.body)).not.toContain("alice@example.test");

    expect(await client.captureMessage({ message: "hi", userKeyHash: hash })).toEqual({
      outcome: "accepted",
      status: 202,
    });
    const msgEvent = JSON.parse(String(send.mock.calls[1][1]?.body).split("\n")[2]);
    expect(msgEvent.user).toEqual({ id: hash });
  });

  it("rejects captureMessage by default without fetching and scrubs sensitive text when opted in (F17)", async () => {
    const send = vi.fn<typeof fetch>().mockResolvedValue(new Response(null, { status: 202 }));
    const defaultClient = new ErrorCaptureClient({ ...config, fetch: send });
    expect(await defaultClient.captureMessage({ message: "plain message" })).toEqual({ outcome: "rejected" });
    const explicitOffClient = new ErrorCaptureClient({ ...config, fetch: send, includeErrorMessage: false });
    expect(await explicitOffClient.captureMessage({ message: "plain message" })).toEqual({ outcome: "rejected" });
    expect(send).not.toHaveBeenCalled();

    const optInClient = new ErrorCaptureClient({ ...config, fetch: send, includeErrorMessage: true });
    const raw = `failed for bob@example.test Bearer eyJsecret.token password=hunter2 order 9876543210`;
    expect(await optInClient.captureMessage({ message: raw, level: "error" })).toEqual({
      outcome: "accepted",
      status: 202,
    });
    expect(send).toHaveBeenCalledOnce();
    const event = JSON.parse(String(send.mock.calls[0][1]?.body).split("\n")[2]);
    expect(event.message).not.toContain("bob@example.test");
    expect(event.message).not.toContain("eyJsecret.token");
    expect(event.message).not.toContain("hunter2");
    expect(event.message).not.toContain("9876543210");
    expect(event.message).toContain("[email]");
    expect(event.message).toContain("[redacted]");
    expect(event.message).toContain("[number]");
  });

  it("limits concurrent in-flight captures to 4 and recovers when one finishes (F17)", async () => {
    const resolvers: Array<() => void> = [];
    const send = vi.fn<typeof fetch>(
      () =>
        new Promise<Response>((resolve) => {
          resolvers.push(() => resolve(new Response(null, { status: 202 })));
        }),
    );
    const client = new ErrorCaptureClient({ ...config, fetch: send });

    const inFlight = [
      client.captureException({ error: new Error("e1") }),
      client.captureException({ error: new Error("e2") }),
      client.captureException({ error: new Error("e3") }),
      client.captureException({ error: new Error("e4") }),
    ];
    expect(send).toHaveBeenCalledTimes(4);
    expect(await client.captureException({ error: new Error("e5") })).toEqual({ outcome: "limited" });
    expect(send).toHaveBeenCalledTimes(4);

    resolvers[0]();
    expect(await inFlight[0]).toEqual({ outcome: "accepted", status: 202 });

    const fifth = client.captureException({ error: new Error("e5-retry") });
    expect(send).toHaveBeenCalledTimes(5);
    for (let i = 1; i < resolvers.length; i += 1) {
      resolvers[i]();
    }
    const results = await Promise.all([...inFlight.slice(1), fifth]);
    expect(results).toEqual([
      { outcome: "accepted", status: 202 },
      { outcome: "accepted", status: 202 },
      { outcome: "accepted", status: 202 },
      { outcome: "accepted", status: 202 },
    ]);
  });
});

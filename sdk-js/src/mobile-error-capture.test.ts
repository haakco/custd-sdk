import { describe, expect, it, vi } from "vitest";
import type { MobileErrorPayload } from "./ingest-types.js";
import { installReactNativeErrorCapture, MobileErrorCaptureClient } from "./mobile-error-capture.js";

const VALID_MOBILE_KEY = `site_mk_${"a".repeat(32)}`;
const BASE_PAYLOAD: MobileErrorPayload = {
  eventId: "0123456789abcdef0123456789abcdef",
  platform: "react-native",
  exceptionType: "TypeError",
  frames: [{ filename: "src/screens/Home.tsx", lineno: 42, colno: 7, function: "renderHome" }],
  mode: "unhandled",
  environment: "production",
  release: "app@1.2.3+45",
  correlationId: "01ARZ3NDEKTSV4RRFFQ69G5FAV",
  userKeyHash: "b".repeat(64),
};

describe("MobileErrorCaptureClient", () => {
  it("validates mobileKey starts with site_mk_ and never leaks it in errors", () => {
    const forbiddenKeys = [`site_pk_${"a".repeat(32)}`, `site_ek_${"a".repeat(32)}`, "site_mk_short", "not-a-key", ""];
    for (const badKey of forbiddenKeys) {
      let caught: unknown;
      try {
        new MobileErrorCaptureClient({ baseUrl: "https://ingest.example.test", mobileKey: badKey });
      } catch (err) {
        caught = err;
      }
      expect(caught).toBeInstanceOf(Error);
      expect((caught as Error).message).toMatch(/site_mk_/u);
      if (badKey.length > 8) {
        expect((caught as Error).message).not.toContain(badKey);
      }
    }
    expect(
      () => new MobileErrorCaptureClient({ baseUrl: "http://remote.example.test", mobileKey: VALID_MOBILE_KEY }),
    ).toThrow(/baseUrl/u);
    expect(
      () => new MobileErrorCaptureClient({ baseUrl: "http://127.0.0.1:8087", mobileKey: VALID_MOBILE_KEY }),
    ).not.toThrow();
  });

  it("posts strictly allowlisted payload with X-Custd-Mobile-Key and strips forbidden fields", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValue(
        new Response(JSON.stringify({ eventId: BASE_PAYLOAD.eventId, accepted: true }), { status: 202 }),
      );
    const client = new MobileErrorCaptureClient({
      baseUrl: "https://ingest.example.test",
      mobileKey: VALID_MOBILE_KEY,
      fetch: fetchMock,
    });

    const dirtyPayload = {
      ...BASE_PAYLOAD,
      message: "secret password=123",
      extra: { token: "should-strip" },
      user: { email: "private@example.test" },
      request: { url: "https://private.example.test?code=1" },
      breadcrumbs: [{ message: "clicked" }],
      frames: [
        {
          filename: "src/screens/Home.tsx",
          lineno: 42,
          colno: 7,
          function: "renderHome",
          contextLine: "const secret = 1;",
        },
      ],
    } as unknown as MobileErrorPayload;

    const result = await client.capture(dirtyPayload);
    expect(result).toEqual({ status: "accepted", eventId: BASE_PAYLOAD.eventId });
    expect(fetchMock).toHaveBeenCalledOnce();

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://ingest.example.test/api/v1/errors/mobile/intake");
    expect(init?.method).toBe("POST");
    const headers = init?.headers as Record<string, string>;
    expect(headers["Content-Type"]).toBe("application/json");
    expect(headers["X-Custd-Mobile-Key"]).toBe(VALID_MOBILE_KEY);
    expect(init).toMatchObject({ credentials: "omit", redirect: "manual", referrerPolicy: "no-referrer" });

    const bodyText = String(init?.body);
    const parsed = JSON.parse(bodyText) as Record<string, unknown>;
    expect(parsed).toEqual(BASE_PAYLOAD);
    for (const forbidden of [
      '"message"',
      '"extra"',
      '"user"',
      '"request"',
      '"breadcrumbs"',
      "secret",
      "private@example.test",
      '"contextLine"',
    ]) {
      expect(bodyText).not.toContain(forbidden);
    }
  });

  it("validates frame limits, relative filenames, and metadata bounds before fetching", async () => {
    const fetchMock = vi.fn<typeof fetch>();
    const client = new MobileErrorCaptureClient({
      baseUrl: "https://ingest.example.test",
      mobileKey: VALID_MOBILE_KEY,
      fetch: fetchMock,
    });

    const tooManyFrames = Array.from({ length: 25 }, (_, i) => ({ filename: `file${i}.ts`, lineno: 1 }));
    const invalidPayloads: MobileErrorPayload[] = [
      { ...BASE_PAYLOAD, frames: [] },
      { ...BASE_PAYLOAD, frames: tooManyFrames },
      { ...BASE_PAYLOAD, frames: [{ filename: "https://cdn.example.test/app.js", lineno: 1 }] },
      { ...BASE_PAYLOAD, frames: [{ filename: "../secret.js", lineno: 1 }] },
      { ...BASE_PAYLOAD, frames: [{ filename: "src/../secret.js", lineno: 1 }] },
      { ...BASE_PAYLOAD, frames: [{ filename: "/abs/path/app.js", lineno: 1 }] },
      { ...BASE_PAYLOAD, frames: [{ filename: "app.js?token=1", lineno: 1 }] },
      { ...BASE_PAYLOAD, frames: [{ filename: "app.js#hash", lineno: 1 }] },
      { ...BASE_PAYLOAD, frames: [{ filename: `${"a".repeat(253)}.tsx`, lineno: 1 }] },
      { ...BASE_PAYLOAD, frames: [{ filename: "app.js", lineno: 0 }] },
      { ...BASE_PAYLOAD, eventId: "not-hex" },
      { ...BASE_PAYLOAD, userKeyHash: "short" },
      { ...BASE_PAYLOAD, correlationId: "bad-ulid" },
      { ...BASE_PAYLOAD, exceptionType: "bad type with spaces" },
    ];

    for (const invalid of invalidPayloads) {
      await expect(client.capture(invalid)).rejects.toThrow(/custd:/u);
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("maps 202, 429 Retry-After, 401, 403, 503, non-2xx, and network errors explicitly without leaking key", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ eventId: "fedcba9876543210fedcba9876543210" }), { status: 202 }),
      )
      .mockResolvedValueOnce(new Response("rate limited", { status: 429, headers: { "Retry-After": "17" } }))
      .mockResolvedValueOnce(new Response("rate limited", { status: 429 }))
      .mockResolvedValueOnce(new Response("unauthorized", { status: 401 }))
      .mockResolvedValueOnce(new Response("forbidden", { status: 403 }))
      .mockResolvedValueOnce(new Response("disabled", { status: 503 }))
      .mockResolvedValueOnce(new Response("bad request", { status: 400 }))
      .mockRejectedValueOnce(new Error(`failed with ${VALID_MOBILE_KEY}`));

    const client = new MobileErrorCaptureClient({
      baseUrl: "https://ingest.example.test",
      mobileKey: VALID_MOBILE_KEY,
      fetch: fetchMock,
    });

    expect(await client.capture(BASE_PAYLOAD)).toEqual({
      status: "accepted",
      eventId: "fedcba9876543210fedcba9876543210",
    });
    expect(await client.capture(BASE_PAYLOAD)).toEqual({
      status: "rate_limited",
      retryAfterSeconds: 17,
      willResend: true,
    });
    expect(await client.capture(BASE_PAYLOAD)).toEqual({
      status: "rate_limited",
      retryAfterSeconds: 1,
      willResend: true,
    });
    expect(await client.capture(BASE_PAYLOAD)).toEqual({ status: "unauthorized" });
    expect(await client.capture(BASE_PAYLOAD)).toEqual({ status: "unauthorized" });
    expect(await client.capture(BASE_PAYLOAD)).toEqual({ status: "disabled", willResend: true });
    expect(await client.capture(BASE_PAYLOAD)).toEqual({ status: "failed", httpStatus: 400 });
    expect(await client.capture(BASE_PAYLOAD)).toEqual({ status: "failed", willResend: true });
  });

  it("sends a report again with the event ID of the first try", async () => {
    vi.useFakeTimers();
    try {
      const fetchMock = vi
        .fn<typeof fetch>()
        .mockRejectedValueOnce(new TypeError("offline"))
        .mockResolvedValue(new Response(null, { status: 202 }));
      const { eventId: _eventId, ...report } = BASE_PAYLOAD;
      const client = new MobileErrorCaptureClient({
        baseUrl: "https://ingest.example.test",
        mobileKey: VALID_MOBILE_KEY,
        fetch: fetchMock,
      });
      expect(await client.capture(report)).toEqual({ status: "failed", willResend: true });
      await vi.advanceTimersByTimeAsync(200_000);
      expect(fetchMock).toHaveBeenCalledTimes(2);
      const [first, second] = fetchMock.mock.calls.map(([, init]) => String(init?.body));
      expect(second).toBe(first);
      expect(JSON.parse(first).eventId).toMatch(/^[0-9a-f]{32}$/u);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("installReactNativeErrorCapture", () => {
  it("chains global ErrorUtils handler, captures unhandled rejections and startup errors, deduplicates, and uninstalls", async () => {
    const previousHandler = vi.fn();
    let currentHandler: ((error: unknown, isFatal?: boolean) => void) | undefined = previousHandler;
    const globalErrorUtils = {
      getGlobalHandler: () => currentHandler,
      setGlobalHandler: (next: (error: unknown, isFatal?: boolean) => void) => {
        currentHandler = next;
      },
    };

    let onUnhandledRejection: ((id: number, error: unknown) => void) | undefined;
    const promiseRejectionTarget = {
      enable: vi.fn((opts: { allRejections: boolean; onUnhandled: (id: number, error: unknown) => void }) => {
        onUnhandledRejection = opts.onUnhandled;
      }),
      disable: vi.fn(),
    };

    const capture = vi.fn<MobileErrorCaptureClient["capture"]>().mockResolvedValue({
      status: "accepted",
      eventId: BASE_PAYLOAD.eventId ?? "",
    });
    const onResult = vi.fn();
    let nowMs = 1_000;

    const handle = installReactNativeErrorCapture({
      client: { capture },
      environment: "production",
      release: "mobile@1.0.0",
      globalErrorUtils,
      promiseRejectionTarget,
      onResult,
      now: () => nowMs,
      dedupeWindowMs: 5_000,
    });

    const crash = new TypeError("secret crash message");
    crash.stack = "TypeError: secret crash message\n    at boot (address at index.android.bundle:12:34)";
    currentHandler?.(crash, true);
    expect(previousHandler).toHaveBeenCalledWith(crash, true);
    await vi.waitFor(() => expect(capture).toHaveBeenCalledTimes(1));
    expect(capture.mock.calls[0][0]).toEqual({
      platform: "react-native",
      exceptionType: "TypeError",
      frames: [{ filename: "index.android.bundle", lineno: 12, colno: 34, function: "boot" }],
      mode: "unhandled",
      environment: "production",
      release: "mobile@1.0.0",
    });
    expect(onResult).toHaveBeenCalledWith({ status: "accepted", eventId: BASE_PAYLOAD.eventId });

    // Same object instance is deduplicated even after the time window passes.
    nowMs += 60_000;
    currentHandler?.(crash, true);
    await Promise.resolve();
    expect(capture).toHaveBeenCalledTimes(1);

    // Distinct error with identical signature inside dedupe window is deduplicated.
    nowMs = 2_000;
    const sameLocation = new TypeError("different message");
    sameLocation.stack = "TypeError: different message\n    at boot (address at index.android.bundle:12:34)";
    currentHandler?.(sameLocation, false);
    expect(previousHandler).toHaveBeenCalledWith(sameLocation, false);
    await Promise.resolve();
    expect(capture).toHaveBeenCalledTimes(1);

    // Unhandled promise rejection.
    const rejection = new RangeError("bad range");
    rejection.stack = "RangeError: bad range\n    at load (https://private.example.test/api.js?tok=1:88:3)";
    onUnhandledRejection?.(1, rejection);
    await vi.waitFor(() => expect(capture).toHaveBeenCalledTimes(2));
    expect(capture.mock.calls[1][0]).toMatchObject({
      exceptionType: "RangeError",
      mode: "unhandled",
      frames: [{ filename: "api.js", lineno: 88, colno: 3, function: "load" }],
    });

    // Startup error helper defaults to handled mode.
    const startup = new Error("startup failure");
    startup.stack = "Error: startup failure\n    at init (index.ios.bundle:5:2)";
    const startupResult = await handle.captureStartupError(startup, {
      correlationId: "01ARZ3NDEKTSV4RRFFQ69G5FAV",
      userKeyHash: "c".repeat(64),
    });
    expect(startupResult).toEqual({ status: "accepted", eventId: BASE_PAYLOAD.eventId });
    expect(capture).toHaveBeenCalledTimes(3);
    expect(capture.mock.calls[2][0]).toMatchObject({
      mode: "handled",
      correlationId: "01ARZ3NDEKTSV4RRFFQ69G5FAV",
      userKeyHash: "c".repeat(64),
    });

    // Duplicate startup error returns null.
    expect(await handle.captureStartupError(startup)).toBeNull();
    expect(capture).toHaveBeenCalledTimes(3);

    // Uninstall restores previous handler and disables rejection tracker.
    handle.uninstall();
    expect(currentHandler).toBe(previousHandler);
    expect(promiseRejectionTarget.disable).toHaveBeenCalledOnce();
    expect(await handle.captureStartupError(new Error("after uninstall"))).toBeNull();
    expect(capture).toHaveBeenCalledTimes(3);
  });

  it("falls back to globalThis.ErrorUtils when globalErrorUtils is omitted", async () => {
    const previous = vi.fn();
    let active: ((error: unknown, isFatal?: boolean) => void) | undefined = previous;
    vi.stubGlobal("ErrorUtils", {
      getGlobalHandler: () => active,
      setGlobalHandler: (next: (error: unknown, isFatal?: boolean) => void) => {
        active = next;
      },
    });
    try {
      const capture = vi.fn<MobileErrorCaptureClient["capture"]>().mockResolvedValue({
        status: "accepted",
        eventId: BASE_PAYLOAD.eventId ?? "",
      });
      const handle = installReactNativeErrorCapture({ client: { capture }, environment: "staging" });
      const err = new Error("global hook");
      err.stack = "Error: global hook\n    at main (index.bundle:1:1)";
      active?.(err, false);
      expect(previous).toHaveBeenCalledWith(err, false);
      await vi.waitFor(() => expect(capture).toHaveBeenCalledOnce());
      handle.uninstall();
      expect(active).toBe(previous);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

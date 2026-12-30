import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ErrorCaptureClient } from "./error-capture.js";
import { ErrorResender, errorResendWaitMs } from "./error-resend.js";

interface Rule {
  jitter: number;
  maxWaiting: number;
  cases: Array<{
    name: string;
    resends: number;
    status: number | null;
    retryAfter: string | null;
    waitSeconds: number | null;
  }>;
}

const rule: Rule = JSON.parse(
  readFileSync(new URL("../../contract-fixtures/error-resend.json", import.meta.url), "utf8"),
);
const down = { status: 503, retryAfter: "1" };

describe("error resend", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(async () => {
    await vi.runAllTimersAsync();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it.each(rule.cases)("$name", ({ resends, status, retryAfter, waitSeconds }) => {
    const answer = { status: status ?? undefined, retryAfter };
    for (const [random, factor] of [
      [0, 1],
      [1, 1 + rule.jitter],
    ]) {
      const waitMs = errorResendWaitMs(resends, answer, random);
      if (waitSeconds === null) expect(waitMs).toBeUndefined();
      else expect(waitMs).toBeCloseTo(waitSeconds * 1_000 * factor);
    }
  });

  it("answers at once, sends the same report again and stops after a success", async () => {
    const send = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(null, { status: 503, headers: { "Retry-After": "1" } }))
      .mockRejectedValueOnce(new TypeError("no answer"))
      .mockResolvedValue(new Response(null, { status: 200 }));
    const client = new ErrorCaptureClient({
      baseUrl: "https://errors.example.test",
      writeKey: `site_pk_${"a".repeat(48)}`,
      environment: "test",
      fetch: send,
    });
    expect(await client.captureException({ error: new Error("x") })).toEqual({
      outcome: "rejected",
      status: 503,
      willResend: true,
    });
    expect(send).toHaveBeenCalledTimes(1);
    await vi.runAllTimersAsync();
    expect(send).toHaveBeenCalledTimes(3);
    expect(new Set(send.mock.calls.map(([, init]) => init?.body)).size).toBe(1);
  });

  it("holds a bounded number of reports, and has room again when they are done", async () => {
    const resender = new ErrorResender();
    const send = vi.fn().mockResolvedValue({ status: 200 });
    const taken = Array.from({ length: rule.maxWaiting + 1 }, () => resender.offer(down, send));
    expect(taken.filter(Boolean)).toHaveLength(rule.maxWaiting);
    expect(taken[rule.maxWaiting]).toBe(false);
    await vi.runAllTimersAsync();
    expect(send).toHaveBeenCalledTimes(rule.maxWaiting);
    expect(resender.offer(down, send)).toBe(true);
  });

  it("sends again in a Worker only through waitUntil, and frees the place of a stopped Worker", async () => {
    vi.stubGlobal("navigator", { userAgent: "Cloudflare-Workers" });
    const resender = new ErrorResender();
    expect(resender.offer(down, async () => ({ status: 200 }))).toBe(false);
    const works: Promise<unknown>[] = [];
    const waitUntil = (work: Promise<unknown>) => void works.push(work);
    const never = () => new Promise<never>(() => undefined);
    for (let index = 0; index < rule.maxWaiting; index += 1) resender.offer(down, never, { waitUntil });
    expect(works).toHaveLength(rule.maxWaiting);
    expect(resender.offer(down, never, { waitUntil })).toBe(false);
    vi.setSystemTime(Date.now() + 240_000);
    expect(resender.offer(down, async () => ({ status: 200 }), { waitUntil })).toBe(true);
    await vi.runAllTimersAsync();
    await works[rule.maxWaiting];
  });

  it("tries once more when the page closes, unless the server asked to wait longer", async () => {
    const page = new EventTarget();
    vi.stubGlobal("window", page);
    vi.stubGlobal("document", {});
    const resender = new ErrorResender();
    const send = vi.fn().mockResolvedValue({});
    const early = vi.fn().mockResolvedValue({ status: 200 });
    resender.offer({}, send);
    resender.offer({ status: 429, retryAfter: "30" }, early);
    await vi.advanceTimersByTimeAsync(100);
    page.dispatchEvent(new Event("pagehide"));
    await vi.advanceTimersByTimeAsync(0);
    expect(send).toHaveBeenCalledExactlyOnceWith(true);
    expect(early).not.toHaveBeenCalled();
    await vi.runAllTimersAsync();
    expect(send).toHaveBeenCalledTimes(1);
    expect(early).toHaveBeenCalledExactlyOnceWith(false);
  });
});

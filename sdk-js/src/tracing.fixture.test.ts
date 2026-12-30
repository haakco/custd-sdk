import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  isHealthPath,
  jobOutcome,
  requestOutcome,
  Tracer,
  type TracerConfig,
  tracerFromEnv,
  traceSettingsOf,
} from "./tracing-client.js";
import { callerOf } from "./tracing-ids.js";
import { sqlWithoutValues } from "./tracing-sql.js";

// Every case of contract-fixtures/trace-*.json, which all SDKs run.

interface EnvCase<T> {
  value: string | null;
  expected: T;
}
interface Fixtures {
  sql: { cases: Array<{ name: string; system: string; sql: string; expected: string }> };
  settings: {
    invalidWarning: string;
    keys: Array<{ value: string | null; valid: boolean }>;
    sample: EnvCase<number>[];
    slowMs: EnvCase<number>[];
  };
  "health-paths": { skipped: string[]; traced: string[] };
  parent: {
    cases: Array<{
      name: string;
      header: string | null;
      expected: { traceId: string; parentSpanId: string } | null;
    }>;
  };
  decisions: {
    cases: Array<{
      name: string;
      kind: "request" | "job";
      sample: number;
      slowMs: number;
      random: number;
      durationMs: number;
      statusCode?: number;
      failed?: boolean;
      errorReported: boolean;
      expected: { sent: boolean; kept: string | null };
    }>;
    keptPerMinute: { steps: Array<{ atMs: number; random: number; count: number; expectedSent: number }> };
  };
  "span-limit": {
    maxSpans: number;
    queryDurationsMs: number[];
    expected: { keptQueryIndexes: number[]; queryCount: number; queryDurationMs: number };
  };
  request: {
    cases: Array<{
      name: string;
      config: Record<"baseUrl" | "key" | "serviceName", string> &
        Record<"environment" | "release" | "commit", string | null> &
        Record<"sample" | "slowMs", number>;
      random: number;
      traceparent: string | null;
      newIds: string[];
      startTimeUnixNano: string;
      endTimeUnixNano: string;
      queries: Array<{ system: string; sql: string; startTimeUnixNano: string; endTimeUnixNano: string }>;
      request?: { method: string; route: string | null; statusCode: number; errorType: string | null };
      job?: { name: string; failed: boolean; errorType: string };
      mustNotContain: string[];
      expected: { method: string; url: string; headers: Record<string, string>; body: unknown };
    }>;
  };
  "send-pause": { steps: Array<{ atMs: number; answer: number | null; expectedAttempted: boolean }> };
}

const fixture = <Name extends keyof Fixtures>(name: Name): Fixtures[Name] =>
  JSON.parse(readFileSync(new URL(`../../contract-fixtures/trace-${name}.json`, import.meta.url), "utf8"));

const startMs = 1_798_621_200_000;
const key = `site_tk_${"a".repeat(48)}`;
const ids = { trace: "4bf92f3577b34da6a3ce929d0e0e4736", span: "00f067aa0ba902b7" };

interface SentAttribute {
  key: string;
  value: Record<string, string | number>;
}
interface SentSpan {
  status?: unknown;
  startTimeUnixNano: string;
  endTimeUnixNano: string;
  attributes: SentAttribute[];
}

const spansOf = (body: string | undefined): SentSpan[] =>
  body === undefined ? [] : JSON.parse(body).resourceSpans[0].scopeSpans[0].spans;
const attributeOf = (span: SentSpan, name: string): string | number | null => {
  const found = span.attributes.find((attribute) => attribute.key === name);
  return found === undefined ? null : Object.values(found.value)[0];
};
const nanosToMs = (nanos: string): number => Number(BigInt(nanos) / 1000n) / 1000;

/** A tracer with a clock and a chance that the test sets. */
function testTracer(config: Partial<TracerConfig> = {}) {
  const at = { ms: startMs, random: 0 };
  const tracer = new Tracer({ key, serviceName: "api", now: () => at.ms, random: () => at.random, ...config });
  return { at, tracer };
}

describe("trace fixtures", () => {
  it.each(fixture("sql").cases)("query text: $name", ({ system, sql, expected }) => {
    expect(sqlWithoutValues(system, sql)).toBe(expected);
  });

  it.each(fixture("settings").keys)("key $value is valid: $valid", ({ value, valid }) => {
    const open = () => tracerFromEnv({ serviceName: "api" }, traceSettingsOf({ CUSTD_TRACE_KEY: value }));
    if (value && !valid) expect(open).toThrow(fixture("settings").invalidWarning);
    else expect(open() !== undefined).toBe(valid);
  });

  it.each(fixture("settings").sample)("sample $value means $expected", ({ value, expected }) => {
    const env = { CUSTD_TRACE_KEY: key, CUSTD_TRACE_SAMPLE: value };
    expect(tracerFromEnv({ serviceName: "api" }, traceSettingsOf(env))?.sample).toBe(expected);
  });

  it.each(fixture("settings").slowMs)("slow $value means $expected", ({ value, expected }) => {
    const env = { CUSTD_TRACE_KEY: key, CUSTD_TRACE_SLOW_MS: value };
    expect(tracerFromEnv({ serviceName: "api" }, traceSettingsOf(env))?.slowMs).toBe(expected);
  });

  it("knows health checks by their path", () => {
    const { skipped, traced } = fixture("health-paths");
    expect(skipped.filter(isHealthPath)).toEqual(skipped);
    expect(traced.filter(isHealthPath)).toEqual([]);
  });

  it.each(fixture("parent").cases)("caller: $name", ({ header, expected }) => {
    const caller = callerOf(header);
    expect(caller === undefined ? null : { traceId: caller.traceId, parentSpanId: caller.spanId }).toEqual(expected);
  });

  it.each(fixture("decisions").cases)("which traces are sent: $name", (step) => {
    const { at, tracer } = testTracer({ sample: step.sample, slowMs: step.slowMs });
    at.random = step.random;
    const trace = tracer.start();
    tracer.recordQuery(trace, "sqlite", "select 1", 1);
    at.ms += step.durationMs;
    if (step.errorReported) expect(tracer.reportError(trace)).toEqual(trace.ids);
    const outcome =
      step.kind === "job"
        ? jobOutcome("SendInvoice", step.failed === true)
        : requestOutcome("GET", "/", step.statusCode ?? 0);
    const body = tracer.finish(trace, outcome);

    expect(body !== undefined).toBe(step.expected.sent);
    const spans = spansOf(body);
    expect(spans[0]?.status !== undefined).toBe(body !== undefined && (step.failed ?? (step.statusCode ?? 0) >= 500));
    for (const span of spans) expect(attributeOf(span, "custd.trace.kept")).toBe(step.expected.kept);
  });

  it("keeps a bounded number of traces a minute", () => {
    const { at, tracer } = testTracer();
    for (const step of fixture("decisions").keptPerMinute.steps) {
      at.ms = startMs + step.atMs;
      at.random = step.random;
      let sent = 0;
      for (let index = 0; index < step.count; index += 1) {
        const trace = tracer.start();
        const mayBeSent = tracer.reportError(trace) !== undefined;
        const isSent = tracer.finish(trace, requestOutcome("GET", "/", 500)) !== undefined;
        expect(isSent).toBe(mayBeSent);
        sent += Number(isSent);
      }
      expect(sent).toBe(step.expectedSent);
    }
  });

  it("holds the longest queries", () => {
    const { maxSpans, queryDurationsMs, expected } = fixture("span-limit");
    const { tracer } = testTracer();
    const trace = tracer.start();
    // The place of a query is in its name, which stays in the text.
    queryDurationsMs.forEach((durationMs: number, index: number) => {
      tracer.recordQuery(trace, "sqlite", `select q${index}`, durationMs);
    });
    const spans = spansOf(tracer.finish(trace, requestOutcome("GET", "/", 200)));

    expect(spans).toHaveLength(maxSpans);
    expect(attributeOf(spans[0], "db.query.count")).toBe(String(expected.queryCount));
    expect(attributeOf(spans[0], "db.duration_ms")).toBe(expected.queryDurationMs);
    expect(spans.slice(1).map((span) => attributeOf(span, "db.query.text"))).toEqual(
      expected.keptQueryIndexes.map((index: number) => `select q${index}`),
    );
  });

  it.each(fixture("request").cases)("whole request: $name", async (step) => {
    const newIds = [...step.newIds];
    const requests: Array<{ url: string; init: RequestInit }> = [];
    const { environment, release, commit, ...config } = step.config;
    const { at, tracer } = testTracer({
      ...config,
      environment: environment ?? undefined,
      release: release ?? undefined,
      commit: commit ?? undefined,
      random: () => step.random,
      newId: (bytes) => {
        const id = newIds.shift() ?? "";
        expect(id).toHaveLength(bytes * 2);
        return id;
      },
      fetch: async (url, init) => {
        requests.push({ url: String(url), init: init ?? {} });
        return new Response(null, { status: 202 });
      },
    });
    at.ms = nanosToMs(step.startTimeUnixNano);
    const trace = tracer.start(step.traceparent);
    for (const query of step.queries) {
      at.ms = nanosToMs(query.endTimeUnixNano);
      tracer.recordQuery(trace, query.system, query.sql, at.ms - nanosToMs(query.startTimeUnixNano));
    }
    at.ms = nanosToMs(step.endTimeUnixNano);
    const { job, request } = step;
    const body = tracer.finish(
      trace,
      job
        ? jobOutcome(job.name, job.failed, job.errorType)
        : requestOutcome(
            request?.method ?? "",
            request?.route ?? undefined,
            request?.statusCode ?? 0,
            request?.errorType ?? undefined,
          ),
    );

    expect(await tracer.send(body ?? "")).toBe(true);
    expect(newIds).toEqual([]);
    expect(requests).toHaveLength(1);
    expect(requests[0].url).toBe(step.expected.url);
    expect(requests[0].init).toMatchObject({ method: step.expected.method, headers: step.expected.headers });
    expect(JSON.parse(body ?? "")).toEqual(step.expected.body);
    for (const text of step.mustNotContain) expect(body).not.toContain(text);
  });

  it("sends nothing for a while after a failed send", async () => {
    let attempts = 0;
    let answer: number | null = null;
    const { at, tracer } = testTracer({
      fetch: async () => {
        attempts += 1;
        if (answer === null) throw new Error("no network");
        return new Response(null, { status: answer });
      },
    });
    for (const step of fixture("send-pause").steps) {
      at.ms = startMs + step.atMs;
      answer = step.answer;
      const before = attempts;
      const isAccepted = await tracer.send("{}");
      expect(attempts > before).toBe(step.expectedAttempted);
      expect(isAccepted).toBe(step.expectedAttempted && answer === 202);
    }
  });
});

describe("tracer", () => {
  it("takes every setting from the environment, and leaves out a malformed release and commit", () => {
    const tracer = tracerFromEnv(
      { serviceName: "api", release: "not a release", commit: "not a commit", sample: 1 },
      { CUSTD_TRACE_KEY: key, CUSTD_TRACE_SLOW_MS: "250", CUSTD_API_URL: "http://localhost:8120" },
    );
    expect(tracer).toMatchObject({ url: "http://localhost:8120/v1/traces", sample: 1, slowMs: 250 });
    const body = tracer?.finish(tracer.start(), requestOutcome("GET", "/", 200)) ?? "";
    expect(body).not.toContain("not a");
    expect(tracerFromEnv({ serviceName: "api" }, { CUSTD_TRACE_KEY: key })?.url).toBe("https://custd.com/v1/traces");
  });

  it.each(["http://custd.example.test", "https://custd.example.test/path", "https://user:pass@custd.example.test"])(
    "refuses to send the key to %s",
    (baseUrl) => {
      expect(() => new Tracer({ key, serviceName: "api", baseUrl })).toThrow(fixture("settings").invalidWarning);
    },
  );

  it("gives a valid request when the clock is set back and when text is broken", () => {
    const { at, tracer } = testTracer({ sample: 1 });
    const trace = tracer.start();
    tracer.recordQuery(trace, "sqlite", "select \ud800(", Number.NaN);
    at.ms -= 5_000;
    const [root, query] = spansOf(tracer.finish(trace, requestOutcome("GET", "/", 200)));
    expect(root.endTimeUnixNano).toBe(root.startTimeUnixNano);
    expect(attributeOf(root, "db.duration_ms")).toBe(0);
    expect(attributeOf(query, "db.query.text")).toBe("select \ufffd(");
  });

  it.each([
    ["a name that never ends", "postgresql", `select "a""b 'secret`, "select ?"],
    ["dollar tags of another case", "postgresql", "select $A$x$a$ secret $A$, b", "select ?, b"],
    ["a space that is not ASCII", "postgresql", "select\u00a0'secret'", "select\u00a0?"],
  ])("takes the values out of %s", (_name, system, sql, expected) => {
    expect(sqlWithoutValues(system, sql)).toBe(expected);
  });

  it("reads a hostile query of the largest size quickly", () => {
    const started = performance.now();
    for (const part of ['"', "'", "$a$", "/*", "`", "in(?,", '""', "x'", "a ", "%("]) {
      sqlWithoutValues("postgresql", part.repeat(8192));
      sqlWithoutValues("mysql", part.repeat(8192));
    }
    expect(performance.now() - started).toBeLessThan(2_000);
  });

  it("holds a bounded number of sends at once", async () => {
    let attempts = 0;
    const { tracer } = testTracer({
      fetch: () => {
        attempts += 1;
        return new Promise<Response>(() => undefined);
      },
    });
    for (let index = 0; index < 100; index += 1) void tracer.send("{}");
    expect(attempts).toBe(32);
    expect(await tracer.send("{}")).toBe(false);
  });

  it("makes its own ids", () => {
    const { tracer } = testTracer();
    expect(tracer.start().ids).toEqual({
      traceId: expect.stringMatching(/^[0-9a-f]{32}$/u),
      spanId: expect.stringMatching(/^[0-9a-f]{16}$/u),
    });
    expect(tracer.start(`00-${ids.trace}-${ids.span}-01`).ids.traceId).toBe(ids.trace);
  });
});

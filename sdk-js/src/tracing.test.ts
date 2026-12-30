import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createTracing, nameRoute, recordQuery, reportError, type TracingOptions, traceQuery } from "./tracing.js";

const key = `site_tk_${"a".repeat(48)}`;
const traceparent = "00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01";

interface Sent {
  names: string[];
  traceId: string;
  spanId: string;
  attributes: Record<string, string | number>;
  queries: Array<string | number>;
}

type SentSpan = {
  name: string;
  traceId: string;
  spanId: string;
  attributes: Array<{ key: string; value: Record<string, string | number> }>;
};

/** Tracing that sends every trace to the returned list. */
function recording(options: Partial<TracingOptions> = {}) {
  const sent: Sent[] = [];
  const fetch = vi.fn(async (_url: unknown, init?: RequestInit) => {
    const spans: SentSpan[] = JSON.parse(String(init?.body)).resourceSpans[0].scopeSpans[0].spans;
    const read = (span: SentSpan) =>
      Object.fromEntries(span.attributes.map(({ key: name, value }) => [name, Object.values(value)[0]]));
    sent.push({
      names: spans.map((span) => span.name),
      traceId: spans[0].traceId,
      spanId: spans[0].spanId,
      attributes: read(spans[0]),
      queries: spans.slice(1).map((span) => read(span)["db.query.text"]),
    });
    return new Response(null, { status: 202 });
  });
  const tracing = createTracing({
    key,
    serviceName: "shop",
    sample: 1,
    fetch: fetch as typeof globalThis.fetch,
    ...options,
  });
  return { sent, fetch, tracing };
}

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const get = (path: string, headers?: Record<string, string>) => new Request(`https://shop.test${path}`, { headers });

describe("a fetch handler", () => {
  it("sends one trace with its queries after the response, through waitUntil", async () => {
    const { sent, tracing } = recording();
    const background: Promise<unknown>[] = [];
    const ctx = { waitUntil: (work: Promise<unknown>) => void background.push(work) };
    const handler = tracing.wrapFetch(async (request: Request, env: { NAME: string }, _ctx: typeof ctx) => {
      nameRoute("/orders/:id?");
      const rows = await traceQuery("sqlite", "select * from orders where id = 4711", async () => [env.NAME]);
      recordQuery("postgresql", "select 'secret'", 2.5);
      return new Response(`${rows[0]} ${request.method}`, { status: 201 });
    });

    const response = await handler(get("/orders/4711?token=secret", { traceparent }), { NAME: "ann" }, ctx);
    expect([response.status, await response.text()]).toEqual([201, "ann GET"]);
    expect(background).toHaveLength(1);
    await Promise.all(background);
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({
      names: ["GET /orders/:id", "sqlite", "postgresql"],
      traceId: "4bf92f3577b34da6a3ce929d0e0e4736",
      attributes: { "http.route": "/orders/:id", "http.response.status_code": "201", "db.query.count": "2" },
      queries: ["select * from orders where id = ?", "select ?"],
    });
    expect(JSON.stringify(sent)).not.toMatch(/orders\/4711|= 4711|secret/u);
  });

  it("reads the key from the Worker's own environment", async () => {
    const { sent, tracing } = recording({ key: undefined, env: {} });
    const handler = tracing.wrapFetch(async (_request: Request, _env: unknown) => new Response("ok"));
    await handler(get("/"), { CUSTD_TRACE_KEY: key, DB: {} });
    await vi.waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0].names).toEqual(["GET unmatched"]);
  });

  it("keeps requests that run at the same time apart", async () => {
    const { sent, tracing } = recording();
    const handler = tracing.wrapFetch(async (request: Request) => {
      const name = new URL(request.url).pathname;
      nameRoute(name);
      await pause(name === "/a" ? 10 : 2);
      recordQuery("sqlite", `select ${name.slice(1)}`, 1);
      return new Response(null, { status: 204 });
    });
    await Promise.all([handler(get("/a")), handler(get("/b")), handler(get("/c"))]);
    await vi.waitFor(() => expect(sent).toHaveLength(3));
    const byName = Object.fromEntries(sent.map((trace) => [trace.names[0], trace.queries]));
    expect(byName).toEqual({ "GET /a": ["select a"], "GET /b": ["select b"], "GET /c": ["select c"] });
    expect(new Set(sent.map((trace) => trace.traceId)).size).toBe(3);
  });

  it("passes on an error that nothing handled, and joins it to its trace", async () => {
    const { sent, tracing } = recording({ sample: 0 });
    const error = new TypeError("card 4711 refused");
    const handler = tracing.wrapFetch(async (_request: Request): Promise<Response> => {
      throw error;
    });
    await expect(handler(get("/pay"))).rejects.toBe(error);
    const ids = reportError(error);
    await vi.waitFor(() => expect(sent).toHaveLength(1));
    expect(ids).toEqual({ traceId: sent[0].traceId, spanId: sent[0].spanId });
    expect(sent[0].attributes).toMatchObject({
      "http.response.status_code": "500",
      "error.type": "TypeError",
      "custd.trace.kept": "error",
    });
    expect(JSON.stringify(sent)).not.toContain("card 4711");
  });

  it("keeps the trace of an error that was reported and handled", async () => {
    const { sent, tracing } = recording({ sample: 0 });
    let ids: unknown;
    const handler = tracing.wrapFetch(async (_request: Request) => {
      ids = reportError(new RangeError("x"));
      return new Response("ok");
    });
    await handler(get("/"));
    await vi.waitFor(() => expect(sent).toHaveLength(1));
    expect(ids).toEqual({ traceId: sent[0].traceId, spanId: sent[0].spanId });
    expect(sent[0].attributes["custd.trace.kept"]).toBe("error");
    expect(sent[0].attributes["error.type"]).toBeUndefined();
  });

  it("is off without a key and with a malformed one", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    for (const badKey of [undefined, "site_pk_wrong"]) {
      const { fetch, tracing } = recording({ key: badKey, env: {} });
      const handler = tracing.wrapFetch(async (_request: Request) => {
        recordQuery("sqlite", "select 1", 1);
        expect(reportError(new Error("x"))).toBeUndefined();
        return new Response(String(await traceQuery("sqlite", "select 1", () => 7)));
      });
      expect(await (await handler(get("/"))).text()).toBe("7");
      expect(await tracing.runJob("Nightly", () => 3)).toBe(3);
      expect(fetch).not.toHaveBeenCalled();
      expect(warn).toHaveBeenCalledTimes(badKey ? 1 : 0);
    }
    expect(warn).toHaveBeenCalledWith("custd: tracing is off, because the trace key or the server URL is not valid");
    warn.mockRestore();
  });

  it("reads only its own settings, and only at the start and at the first request", async () => {
    const read: string[] = [];
    const env = new Proxy<Record<string, string | undefined>>(
      {},
      {
        get: (_target, name) => void read.push(String(name)),
        ownKeys: () => {
          throw new Error("the whole environment was copied");
        },
      },
    );
    const { tracing } = recording({ key: undefined, env });
    for (let request = 0; request < 3; request += 1) await tracing.runJob("Nightly", () => 3);
    expect(read).toHaveLength(8);
    expect(new Set(read).size).toBe(4);
  });

  it("finds a key that the application loads after it made the tracing", async () => {
    const env: Record<string, string | undefined> = {};
    const { sent, tracing } = recording({ key: undefined, env });
    env.CUSTD_TRACE_KEY = key;
    await tracing.runJob("Nightly", () => 3);
    await vi.waitFor(() => expect(sent).toHaveLength(1));
  });

  it("skips health checks", async () => {
    const { fetch, tracing } = recording();
    await tracing.wrapFetch(async (_request: Request) => new Response("ok"))(get("/healthz?full=1"));
    expect(fetch).not.toHaveBeenCalled();
  });

  it("never lets a failure of tracing reach the application", async () => {
    const broken = () => {
      throw new Error("tracing is broken");
    };
    const ctx = { waitUntil: broken };
    for (const options of [{ random: broken }, { now: broken }, { newId: broken }, { fetch: broken }, {}]) {
      const { tracing } = recording(options);
      const handler = tracing.wrapFetch(async (_request: Request, _env: unknown, _ctx: unknown) => {
        recordQuery("sqlite", "select 1", 1);
        return new Response("ok");
      });
      expect((await handler(get("/"), {}, ctx)).status).toBe(200);
    }
  });

  it("counts a failed query", async () => {
    const { sent, tracing } = recording();
    const handler = tracing.wrapFetch(async (_request: Request) => {
      await traceQuery("mysql", "select nope", () => Promise.reject(new Error("no table"))).catch(() => undefined);
      return new Response("ok");
    });
    await handler(get("/"));
    await vi.waitFor(() => expect(sent[0]?.queries).toEqual(["select nope"]));
  });
});

describe("a job", () => {
  it("is one trace, also when it fails", async () => {
    const { sent, tracing } = recording({ sample: 0 });
    const error = new SyntaxError("x");
    await expect(tracing.runJob("SendInvoice", () => Promise.reject(error))).rejects.toBe(error);
    await vi.waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0].names).toEqual(["SendInvoice"]);
    expect(sent[0].attributes["error.type"]).toBe("SyntaxError");
    expect(reportError(error)).toEqual({ traceId: sent[0].traceId, spanId: sent[0].spanId });
  });

  it("has not failed when it only goes back to its queue", async () => {
    const { sent, tracing } = recording();
    const delayed = new Error("bullmq:movedToDelayed");
    await expect(tracing.runJob("SendInvoice", () => Promise.reject(delayed))).rejects.toBe(delayed);
    await vi.waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0].attributes["error.type"]).toBeUndefined();
  });

  it("is a part of the request it runs in, and a trace of its own after that", async () => {
    const { sent, tracing } = recording();
    let later: Promise<unknown> = Promise.resolve();
    const handler = tracing.wrapFetch(async (_request: Request) => {
      await tracing.runJob("Inner", () => recordQuery("sqlite", "select a", 1));
      later = pause(5).then(() => {
        recordQuery("sqlite", "select lost", 1);
        return tracing.runJob("Later", () => recordQuery("sqlite", "select b", 1));
      });
      return new Response("ok");
    });
    await handler(get("/"));
    await later;
    await vi.waitFor(() => expect(sent).toHaveLength(2));
    expect(sent.map(({ names, queries }) => [names[0], queries])).toEqual([
      ["GET unmatched", ["select a"]],
      ["Later", ["select b"]],
    ]);
  });

  it("sends through the Worker's waitUntil", async () => {
    const { tracing } = recording({ key: undefined, env: {} });
    const waitUntil = vi.fn();
    await tracing.runJob("Nightly", () => undefined, { env: { CUSTD_TRACE_KEY: key }, ctx: { waitUntil } });
    expect(waitUntil).toHaveBeenCalledOnce();
  });
});

describe("Node middleware", () => {
  let stop = () => {};
  afterEach(() => stop());

  type Request = IncomingMessage & { route?: { path: unknown }; app?: unknown };

  async function serve(handler: (request: Request, response: ServerResponse) => void): Promise<string> {
    const server = createServer(handler);
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    stop = () => server.close();
    const address = server.address();
    return `http://127.0.0.1:${typeof address === "object" ? address?.port : ""}`;
  }

  it("sends after the response, names the route, and keeps requests apart", async () => {
    const { sent, tracing } = recording();
    const origin = await serve((request, response) =>
      tracing.middleware(request, response, async () => {
        const id = Number(request.url?.split("/")[2]?.slice(0, 1));
        await pause(10 - id * 4);
        recordQuery("postgresql", `select q${id} from t where a = 'secret'`, 1);
        if (id === 2) nameRoute("/named/:id");
        else {
          request.route = { path: "/orders/:id" };
          request.app = { router: { stack: [{ route: request.route }] } };
        }
        response.writeHead(id === 1 ? 503 : 200);
        response.end("ok");
      }),
    );
    await Promise.all([1, 2].map((id) => fetch(`${origin}/orders/${id}?token=secret`, { headers: { traceparent } })));
    await vi.waitFor(() => expect(sent).toHaveLength(2));
    const byName = Object.fromEntries(sent.map((trace) => [trace.names[0], trace]));
    expect(byName["GET /orders/:id"].queries).toEqual(["select q1 from t where a = ?"]);
    expect(byName["GET /orders/:id"].attributes["http.response.status_code"]).toBe("503");
    expect(byName["GET /named/:id"].queries).toEqual(["select q2 from t where a = ?"]);
    expect(sent[0].traceId).toBe("4bf92f3577b34da6a3ce929d0e0e4736");
    expect(JSON.stringify(sent)).not.toContain("secret");
  });

  it("names the class of the error that was reported for a failed request", async () => {
    const { sent, tracing } = recording();
    const origin = await serve((request, response) =>
      tracing.middleware(request, response, () => {
        reportError(new RangeError("secret"));
        response.writeHead(500);
        response.end();
      }),
    );
    await fetch(origin);
    await vi.waitFor(() => expect(sent[0]?.attributes["error.type"]).toBe("RangeError"));
  });

  it("skips health checks and a second copy of itself", async () => {
    const { sent, tracing } = recording();
    const origin = await serve((request, response) =>
      tracing.middleware(request, response, () =>
        tracing.middleware(request, response, () => {
          response.end();
        }),
      ),
    );
    await fetch(`${origin}/up?x=1`);
    await fetch(`${origin}/orders`);
    await vi.waitFor(() => expect(sent).toHaveLength(1));
    await pause(20);
    expect(sent.map((trace) => trace.names[0])).toEqual(["GET unmatched"]);
  });

  it("posts once to a real server, and does not follow a redirect", async () => {
    const paths: Array<string | undefined> = [];
    const origin = await serve((request, response) => {
      paths.push(request.url);
      response.writeHead(307, { Location: "/elsewhere" });
      response.end();
    });
    const tracing = createTracing({ key, serviceName: "shop", sample: 1, baseUrl: origin });
    await tracing.runJob("First", () => undefined);
    await vi.waitFor(() => expect(paths).toEqual(["/v1/traces"]));
    await pause(20);
    await tracing.runJob("InThePause", () => undefined);
    await pause(20);
    expect(paths).toEqual(["/v1/traces"]);
  });
});

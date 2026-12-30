import { describe, expect, it } from "vitest";
import { expressRoute } from "./tracing-express.js";

const route = { path: "/:id" };
const router = (...stack: unknown[]) => Object.assign(() => undefined, { stack });
const own = { route, handle: () => undefined };
const middleware = { rawPath: "/", handle: () => undefined };

describe("the template of an Express route", () => {
  it.each([
    ["a route of the application itself", [middleware, own], "/:id"],
    ["a mounted router", [{ rawPath: "/orders", handle: router(own) }], "/orders/:id"],
    [
      "a router in a router, with a parameter",
      [{ rawPath: "/tenants/:t", handle: router(middleware, { rawPath: "/orders", handle: router(own) }) }],
      "/tenants/:t/orders/:id",
    ],
    ["a router that is mounted on the root", [{ rawPath: "/", handle: router(own) }], "/:id"],
    ["a mount whose template Express does not keep", [{ path: "/tenants/acme", handle: router(own) }], undefined],
    [
      "a router that is mounted twice",
      [
        { rawPath: "/a", handle: router(own) },
        { rawPath: "/b", handle: router(own) },
      ],
      undefined,
    ],
    ["a route that cannot be found", [middleware], undefined],
  ])("%s", (_name, stack, expected) => {
    expect(expressRoute({ route, app: { router: { stack } } })).toBe(expected);
  });

  it("has none for a mounted application, which knows only its own part", () => {
    expect(expressRoute({ route, app: { parent: () => undefined, router: { stack: [own] } } })).toBeUndefined();
  });

  it("reads Express 4, where app.router throws", () => {
    const app = {
      _router: { stack: [own] },
      get router() {
        throw new Error("'app.router' is deprecated!");
      },
    };
    expect(expressRoute({ route, app })).toBe("/:id");
  });

  it("writes an optional parameter as a required one, and the root of a mount without a slash at its end", () => {
    const optional = { path: "/:id?" };
    const root = { path: "/" };
    const app = {
      router: { stack: [{ route: optional }, { rawPath: "/orders", handle: router({ route: root }) }] },
    };
    expect(expressRoute({ route: optional, app })).toBe("/:id");
    expect(expressRoute({ route: root, app })).toBe("/orders");
  });

  it.each([{}, { route: undefined }, { route }, { route, app: {} }])("has none for %o", (request) => {
    expect(expressRoute(request)).toBeUndefined();
  });
});

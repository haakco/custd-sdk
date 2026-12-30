/** The parts of an Express request that say which route it matched. */
export interface ExpressRequest {
  route?: object;
  app?: unknown;
}

interface ExpressLayer {
  route?: unknown;
  /** The template that a router is mounted on. Express keeps it from version 2.3 of its router package. */
  rawPath?: unknown;
  /** A mounted router is a function that has layers of its own. */
  handle?: { stack?: ExpressLayer[] };
}

interface ExpressApp {
  /** The application that this one is mounted in. */
  parent?: unknown;
  /** Express 5. In Express 4 reading it throws. */
  router?: { stack: ExpressLayer[] };
  /** Express 4. */
  _router?: { stack: ExpressLayer[] };
}

/**
 * The full template of the route that a request matched. Undefined when a part of it is not known: Express itself gives
 * a mounted router only the address, which must not be sent, and a route without its mount looks like other routes.
 */
export function expressRoute(request: ExpressRequest): string | undefined {
  const app = request.app as ExpressApp | undefined;
  const stack = (app?._router ?? app?.router)?.stack;
  if (!request.route || !stack || app?.parent) return undefined;
  const templates = templatesOf(request.route, stack, "");
  return templates.length === 1 ? templates[0] : undefined;
}

/** One entry for each place of the route. A list or a regular expression is the application's own code too. */
function templatesOf(route: object, stack: ExpressLayer[], mount: string | undefined): Array<string | undefined> {
  return stack.flatMap((layer) => {
    if (layer.route === route) {
      const template = join(mount, (route as { path?: unknown }).path);
      return [template === "" ? "/" : template];
    }
    const inner = layer.handle?.stack;
    return inner ? templatesOf(route, inner, join(mount, layer.rawPath)) : [];
  });
}

function join(mount: string | undefined, path: unknown): string | undefined {
  if (mount === undefined || path === undefined) return undefined;
  return path === "/" ? mount : mount + withoutQuestionMarks(String(path));
}

/** Custd cuts a route at a question mark, so an optional parameter is written as a required one. */
export const withoutQuestionMarks = (template: string): string => template.replace(/\?/gu, "");

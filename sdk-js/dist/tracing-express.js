/**
 * The full template of the route that a request matched. Undefined when a part of it is not known: Express itself gives
 * a mounted router only the address, which must not be sent, and a route without its mount looks like other routes.
 */
export function expressRoute(request) {
    const app = request.app;
    const stack = (app?._router ?? app?.router)?.stack;
    if (!request.route || !stack || app?.parent)
        return undefined;
    const templates = templatesOf(request.route, stack, "");
    return templates.length === 1 ? templates[0] : undefined;
}
/** One entry for each place of the route. A list or a regular expression is the application's own code too. */
function templatesOf(route, stack, mount) {
    return stack.flatMap((layer) => {
        if (layer.route === route) {
            const template = join(mount, route.path);
            return [template === "" ? "/" : template];
        }
        const inner = layer.handle?.stack;
        return inner ? templatesOf(route, inner, join(mount, layer.rawPath)) : [];
    });
}
function join(mount, path) {
    if (mount === undefined || path === undefined)
        return undefined;
    return path === "/" ? mount : mount + withoutQuestionMarks(String(path));
}
/** Custd cuts a route at a question mark, so an optional parameter is written as a required one. */
export const withoutQuestionMarks = (template) => template.replace(/\?/gu, "");

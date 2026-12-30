/** The parts of an Express request that say which route it matched. */
export interface ExpressRequest {
    route?: object;
    app?: unknown;
}
/**
 * The full template of the route that a request matched. Undefined when a part of it is not known: Express itself gives
 * a mounted router only the address, which must not be sent, and a route without its mount looks like other routes.
 */
export declare function expressRoute(request: ExpressRequest): string | undefined;
/** Custd cuts a route at a question mark, so an optional parameter is written as a required one. */
export declare const withoutQuestionMarks: (template: string) => string;

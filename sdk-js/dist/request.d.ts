/** The server-side identifiers of one answer. `requestId` is empty when the server sent none. */
export type ResponseMetadata = {
    requestId: string;
};
export type RequestOptions = {
    signal?: AbortSignal;
    /** Stable key for retry-safe POST operations supported by the API. */
    idempotencyKey?: string;
    /**
     * The platform user a machine credential acts for, sent as
     * X-Custd-Owning-User-UUID. Required by the /admin/auth-projects surface for a
     * machine caller; a human administrator's own token subject is the actor and
     * leaves it unset.
     */
    owningUserUuid?: string;
    /**
     * Receives the server's request identifier of this call's answer, accepted or refused, so a
     * caller can quote the request the server logged. A refusal also carries it as `requestId`.
     */
    metadata?: ResponseMetadata;
};
/** The options of a call that a system administrator can aim at one company. */
export type CompanyRequestOptions = RequestOptions & {
    /** The company the call acts on; the caller's own when left out. */
    companySlug?: string;
};
/** The header that names the company an operator acts for, on the calls that take it there and not in the query. */
export declare const EFFECTIVE_COMPANY_HEADER = "X-Custd-Effective-Company";
export declare function companyHeader(options?: CompanyRequestOptions): Record<string, string>;
/** Sends one call and reads its JSON answer. The path starts below /api/v1. */
export type ApiRequester = <T>(method: string, path: string, body?: unknown, options?: RequestOptions, headers?: Record<string, string>) => Promise<T>;
/** Sends one call and returns the accepted response, for an answer that is not JSON. */
export type ApiResponder = (method: string, path: string, body?: unknown, options?: RequestOptions, headers?: Record<string, string>) => Promise<Response>;
/** The answer of a read that names the ETag the caller already has. */
export type AppConditionalRead<T> = {
    status: "modified";
    data: T;
    etag: string | null;
} | {
    status: "not_modified";
    etag: string;
};
type QueryValue = string | number | boolean | readonly string[] | null | undefined;
/**
 * Fills the `{name}` places of a route and adds the query values that are set. A list is one comma-separated value. An
 * empty place, `.` or `..` would reach another route, so it is refused.
 */
export declare function apiPath(route: string, places: Record<string, string | number>, query?: Record<string, QueryValue>): string;
/**
 * Custd sends an empty list or map as null in places. This replaces each null at the given places with an empty one. A
 * place is a dotted path: `[]` is every item of the list before it, `.{}` every value of a map, a name with `{}` a map,
 * and `[]` alone the answer itself.
 */
export declare function fillLists<T>(answer: T, places: readonly string[]): T;
/** Refuses a call without its idempotency key, on the routes that need one. */
export declare function requireIdempotencyKey(options: RequestOptions | undefined): RequestOptions;
/** Makes the idempotency key a caller left out, for a call that is sent once. */
export declare function withIdempotencyKey(options: RequestOptions | undefined): RequestOptions;
/** Reads a route that answers 304 while the caller's ETag still holds. */
export declare function conditionalRead<T>(respond: ApiResponder, path: string, etag: string | undefined, options?: RequestOptions, lists?: readonly string[]): Promise<AppConditionalRead<T>>;
export {};

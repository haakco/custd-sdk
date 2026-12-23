import type { RequestOptions } from "./index.js";
/** Sends one admin call through the client's transport: sign-in, retries, errors and null lists are its job. */
export type AdminRequester = <T>(method: string, path: string, body?: unknown, options?: RequestOptions) => Promise<T>;
/** Adds the query values that are set to an admin route. */
export declare function adminPath(path: string, query?: Record<string, string | undefined>): string;

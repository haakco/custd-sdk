import type { ApplicationPrincipal } from "./application-token-verifier.js";
/** Hosting live mounted Secret directory carrying per-database credential JSON files and `_meta.json`. */
export declare const DEFAULT_HOSTING_DATABASE_CREDENTIALS_DIR = "/run/hosting/databases";
/** Environment variable overriding `DEFAULT_HOSTING_DATABASE_CREDENTIALS_DIR` when `dir` is unset. */
export declare const ENV_HOSTING_DATABASE_CREDENTIALS_DIR = "HOSTING_DATABASE_CREDENTIALS_DIR";
/** Default idle duration (5 minutes) after which `evictIdle` closes a cached handle. */
export declare const DEFAULT_ORG_DB_IDLE_TTL_MS: number;
/** Default minimum interval (2 seconds) between credential file reads per cached key. */
export declare const DEFAULT_ORG_DB_REFRESH_INTERVAL_MS: number;
/** Supported credential and metadata `schemaVersion`. */
export declare const ORG_DATABASE_SCHEMA_VERSION = 1;
/** Reported when an organisation's database credential is missing, malformed, or could not be opened. */
export declare class OrgDatabaseUnavailableError extends Error {
    readonly name = "OrgDatabaseUnavailableError";
    readonly code = "org_database_unavailable";
    readonly cause?: unknown;
    constructor(detail: string, options?: {
        cause?: unknown;
    });
}
/** Reported when a mapped database key violates the Hosting key grammar. */
export declare class OrgDatabaseInvalidKeyError extends Error {
    readonly name = "OrgDatabaseInvalidKeyError";
    readonly code = "org_database_invalid_key";
    constructor(detail: string);
}
/** Reported when a lookup arrives after `close()`. */
export declare class OrgDatabaseRouterClosedError extends Error {
    readonly name = "OrgDatabaseRouterClosedError";
    readonly code = "org_database_router_closed";
    constructor();
}
/** One `<dir>/<key>.json` record in Hosting's live mounted database credentials directory. */
export type OrgDatabaseCredential = {
    schemaVersion: number;
    key: string;
    databaseUuid: string;
    engine: string;
    host: string;
    port: number;
    database: string;
    user: string;
    password: string;
    url: string;
    tlsCaPath?: string;
    credentialVersion: number;
    desiredGeneration: number;
};
/** Describes `<dir>/_meta.json` in Hosting's live mounted database credentials directory. */
export type OrgDatabaseMeta = {
    schemaVersion: number;
    desiredGeneration: number;
    credentialRevision: number;
    keys: string[];
    digest: string;
};
export type OrgDBRouterConfig = {
    /** Mounted database credentials directory. Defaults to `HOSTING_DATABASE_CREDENTIALS_DIR`, else `/run/hosting/databases`. */
    dir?: string;
    /** Bounds how long an unused handle stays cached before `evictIdle` closes it. Defaults to 5 minutes. */
    idleTtlMs?: number;
    /** Minimum interval between credential file reads per cached key. `0` checks on every call. */
    refreshIntervalMs?: number;
    /** Maps an organisation ID to its Hosting database key. Defaults to validating `organisationId` directly. */
    keyForOrganisation?: (organisationId: string) => string;
    /** Clock returning epoch milliseconds; defaults to `Date.now`. */
    now?: () => number;
};
/** Returns production defaults for `OrgDBRouter`. */
export declare function defaultOrgDBRouterConfig(): OrgDBRouterConfig;
/** Formats non-secret metadata only; `password` and `url` are always omitted. */
export declare function formatOrgDatabaseCredential(cred: OrgDatabaseCredential): string;
/**
 * Checks that `key` matches Hosting's strict database key grammar
 * (`^[a-z][a-z0-9_]{0,62}$`), rejecting traversal segments, punctuation, and uppercase characters.
 */
export declare function validateOrgDatabaseKey(key: string): void;
/** Reads and validates `<dir>/_meta.json` without leaking file contents. */
export declare function readOrgDatabaseMeta(dir?: string): OrgDatabaseMeta;
/**
 * Lazily opens, caches, hot-rotates, and evicts per-organisation database handles
 * backed by Hosting's live mounted database credentials directory.
 */
export declare class OrgDBRouter<T> {
    private readonly dir;
    private readonly idleTtlMs;
    private readonly refreshIntervalMs;
    private readonly keyForOrganisation;
    private readonly now;
    private readonly openFn;
    private readonly closeFn?;
    private closed;
    private readonly slots;
    constructor(config: OrgDBRouterConfig, open: (cred: OrgDatabaseCredential) => T | Promise<T>, close?: (handle: T) => void | Promise<void>);
    /** Reads `<dir>/_meta.json` from the router's configured credentials directory. */
    meta(): OrgDatabaseMeta;
    /**
     * Returns the database handle for `principal.organisationId`, failing closed when
     * `principal` is missing or carries no `organisationId`.
     */
    forPrincipal(principal: Pick<ApplicationPrincipal, "organisationId"> | null | undefined): Promise<T>;
    /**
     * Resolves `organisationId` to its validated Hosting database key, verifies the
     * mounted credential file, and returns a live handle (hot-swapping on credential
     * version or digest changes and failing closed if the file disappears or becomes invalid).
     */
    forOrganisation(organisationId: string): Promise<T>;
    /** Closes and removes cached handles unused for longer than `idleTtlMs`, returning the evicted count. */
    evictIdle(nowMs?: number): Promise<number>;
    /** Closes every cached handle and causes all subsequent lookups to throw `OrgDatabaseRouterClosedError`. */
    close(): Promise<void>;
    private refreshAndGetLocked;
    private readCredentialFile;
    private resolveKey;
    private getOrCreateSlot;
    private runInSlot;
    private evictSlotLocked;
    private closeHandle;
}

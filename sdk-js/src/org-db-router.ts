import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { ApplicationPrincipal } from "./application-token-verifier.js";

/** Hosting live mounted Secret directory carrying per-database credential JSON files and `_meta.json`. */
export const DEFAULT_HOSTING_DATABASE_CREDENTIALS_DIR = "/run/hosting/databases";

/** Environment variable overriding `DEFAULT_HOSTING_DATABASE_CREDENTIALS_DIR` when `dir` is unset. */
export const ENV_HOSTING_DATABASE_CREDENTIALS_DIR = "HOSTING_DATABASE_CREDENTIALS_DIR";

/** Default idle duration (5 minutes) after which `evictIdle` closes a cached handle. */
export const DEFAULT_ORG_DB_IDLE_TTL_MS = 5 * 60 * 1000;

/** Default minimum interval (2 seconds) between credential file reads per cached key. */
export const DEFAULT_ORG_DB_REFRESH_INTERVAL_MS = 2 * 1000;

/** Supported credential and metadata `schemaVersion`. */
export const ORG_DATABASE_SCHEMA_VERSION = 1;

const ORG_DATABASE_KEY_PATTERN = /^[a-z][a-z0-9_]{0,62}$/;

/** Reported when an organisation's database credential is missing, malformed, or could not be opened. */
export class OrgDatabaseUnavailableError extends Error {
  readonly name = "OrgDatabaseUnavailableError";
  readonly code = "org_database_unavailable";
  readonly cause?: unknown;

  constructor(detail: string, options?: { cause?: unknown }) {
    super(`custd: organisation database unavailable: ${detail}`);
    this.cause = options?.cause;
  }
}

/** Reported when a mapped database key violates the Hosting key grammar. */
export class OrgDatabaseInvalidKeyError extends Error {
  readonly name = "OrgDatabaseInvalidKeyError";
  readonly code = "org_database_invalid_key";

  constructor(detail: string) {
    super(`custd: invalid organisation database key: ${detail}`);
  }
}

/** Reported when a lookup arrives after `close()`. */
export class OrgDatabaseRouterClosedError extends Error {
  readonly name = "OrgDatabaseRouterClosedError";
  readonly code = "org_database_router_closed";

  constructor() {
    super("custd: organisation database router closed");
  }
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
export function defaultOrgDBRouterConfig(): OrgDBRouterConfig {
  return {
    dir: resolveOrgDBDir(),
    idleTtlMs: DEFAULT_ORG_DB_IDLE_TTL_MS,
    refreshIntervalMs: DEFAULT_ORG_DB_REFRESH_INTERVAL_MS,
  };
}

/** Formats non-secret metadata only; `password` and `url` are always omitted. */
export function formatOrgDatabaseCredential(cred: OrgDatabaseCredential): string {
  return `OrgDatabaseCredential{key=${JSON.stringify(cred.key)} databaseUuid=${JSON.stringify(cred.databaseUuid)} engine=${JSON.stringify(cred.engine)} host=${JSON.stringify(cred.host)} port=${cred.port} database=${JSON.stringify(cred.database)} user=${JSON.stringify(cred.user)} credentialVersion=${cred.credentialVersion} desiredGeneration=${cred.desiredGeneration}}`;
}

/**
 * Checks that `key` matches Hosting's strict database key grammar
 * (`^[a-z][a-z0-9_]{0,62}$`), rejecting traversal segments, punctuation, and uppercase characters.
 */
export function validateOrgDatabaseKey(key: string): void {
  if (!ORG_DATABASE_KEY_PATTERN.test(key)) {
    throw new OrgDatabaseInvalidKeyError(JSON.stringify(key));
  }
}

/** Reads and validates `<dir>/_meta.json` without leaking file contents. */
export function readOrgDatabaseMeta(dir?: string): OrgDatabaseMeta {
  const resolvedDir = resolveOrgDBDir(dir);
  let raw: Uint8Array;
  try {
    raw = readFileSync(join(resolvedDir, "_meta.json"));
  } catch (error) {
    throw new OrgDatabaseUnavailableError("read metadata failed", { cause: error });
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(new TextDecoder().decode(raw));
  } catch {
    throw new OrgDatabaseUnavailableError("invalid metadata payload");
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new OrgDatabaseUnavailableError("invalid metadata payload");
  }
  const meta = parsed as OrgDatabaseMeta;
  if (meta.schemaVersion !== ORG_DATABASE_SCHEMA_VERSION) {
    throw new OrgDatabaseUnavailableError(`unsupported metadata schema version ${String(meta.schemaVersion)}`);
  }
  return {
    schemaVersion: meta.schemaVersion,
    desiredGeneration: typeof meta.desiredGeneration === "number" ? meta.desiredGeneration : 0,
    credentialRevision: typeof meta.credentialRevision === "number" ? meta.credentialRevision : 0,
    keys: Array.isArray(meta.keys) ? meta.keys.filter((k): k is string => typeof k === "string") : [],
    digest: typeof meta.digest === "string" ? meta.digest : "",
  };
}

type OrgDBSlot<T> = {
  hasHandle: boolean;
  handle: T | undefined;
  version: number;
  digest: string;
  lastUsedMs: number;
  checkedAtMs: number;
  pending: Promise<void>;
};

/**
 * Lazily opens, caches, hot-rotates, and evicts per-organisation database handles
 * backed by Hosting's live mounted database credentials directory.
 */
export class OrgDBRouter<T> {
  private readonly dir: string;
  private readonly idleTtlMs: number;
  private readonly refreshIntervalMs: number;
  private readonly keyForOrganisation: (organisationId: string) => string;
  private readonly now: () => number;
  private readonly openFn: (cred: OrgDatabaseCredential) => T | Promise<T>;
  private readonly closeFn?: (handle: T) => void | Promise<void>;

  private closed = false;
  private readonly slots = new Map<string, OrgDBSlot<T>>();

  constructor(
    config: OrgDBRouterConfig,
    open: (cred: OrgDatabaseCredential) => T | Promise<T>,
    close?: (handle: T) => void | Promise<void>,
  ) {
    if (typeof open !== "function") {
      throw new Error("custd: open function is required");
    }
    if (config.idleTtlMs !== undefined && config.idleTtlMs < 0) {
      throw new Error("custd: idle TTL must not be negative");
    }
    if (config.refreshIntervalMs !== undefined && config.refreshIntervalMs < 0) {
      throw new Error("custd: refresh interval must not be negative");
    }

    this.dir = resolveOrgDBDir(config.dir);
    this.idleTtlMs =
      config.idleTtlMs === undefined || config.idleTtlMs === 0 ? DEFAULT_ORG_DB_IDLE_TTL_MS : config.idleTtlMs;
    this.refreshIntervalMs = config.refreshIntervalMs ?? 0;
    this.keyForOrganisation = config.keyForOrganisation ?? defaultKeyForOrganisation;
    this.now = config.now ?? Date.now;
    this.openFn = open;
    this.closeFn = close;
  }

  /** Reads `<dir>/_meta.json` from the router's configured credentials directory. */
  meta(): OrgDatabaseMeta {
    return readOrgDatabaseMeta(this.dir);
  }

  /**
   * Returns the database handle for `principal.organisationId`, failing closed when
   * `principal` is missing or carries no `organisationId`.
   */
  async forPrincipal(principal: Pick<ApplicationPrincipal, "organisationId"> | null | undefined): Promise<T> {
    if (!principal || principal.organisationId.trim() === "") {
      throw new OrgDatabaseUnavailableError("missing organisation principal");
    }
    return this.forOrganisation(principal.organisationId);
  }

  /**
   * Resolves `organisationId` to its validated Hosting database key, verifies the
   * mounted credential file, and returns a live handle (hot-swapping on credential
   * version or digest changes and failing closed if the file disappears or becomes invalid).
   */
  async forOrganisation(organisationId: string): Promise<T> {
    if (this.closed) {
      throw new OrgDatabaseRouterClosedError();
    }
    const key = this.resolveKey(organisationId);
    const slot = this.getOrCreateSlot(key);
    return this.runInSlot(slot, async () => {
      if (this.closed) {
        throw new OrgDatabaseRouterClosedError();
      }
      const nowMs = this.now();
      if (slot.hasHandle && this.refreshIntervalMs > 0 && nowMs - slot.checkedAtMs < this.refreshIntervalMs) {
        slot.lastUsedMs = nowMs;
        return slot.handle as T;
      }
      return this.refreshAndGetLocked(key, slot, nowMs);
    });
  }

  /** Closes and removes cached handles unused for longer than `idleTtlMs`, returning the evicted count. */
  async evictIdle(nowMs?: number): Promise<number> {
    if (this.closed) {
      return 0;
    }
    const currentMs = nowMs ?? this.now();
    let evicted = 0;
    for (const slot of [...this.slots.values()]) {
      await this.runInSlot(slot, async () => {
        if (slot.hasHandle && currentMs - slot.lastUsedMs > this.idleTtlMs) {
          await this.evictSlotLocked(slot);
          evicted += 1;
        }
      });
    }
    return evicted;
  }

  /** Closes every cached handle and causes all subsequent lookups to throw `OrgDatabaseRouterClosedError`. */
  async close(): Promise<void> {
    if (this.closed) {
      return;
    }
    this.closed = true;
    const slots = [...this.slots.values()];
    this.slots.clear();
    const errors: unknown[] = [];
    for (const slot of slots) {
      await this.runInSlot(slot, async () => {
        try {
          await this.evictSlotLocked(slot);
        } catch (error) {
          errors.push(error);
        }
      });
    }
    if (errors.length === 1) {
      throw errors[0];
    }
    if (errors.length > 1) {
      throw new Error(
        `custd: failed to close ${errors.length} org database handles: ${errors
          .map((error) => (error instanceof Error ? error.message : String(error)))
          .join("; ")}`,
      );
    }
  }

  private async refreshAndGetLocked(key: string, slot: OrgDBSlot<T>, nowMs: number): Promise<T> {
    let loaded: { cred: OrgDatabaseCredential; digest: string };
    try {
      loaded = this.readCredentialFile(key);
    } catch (error) {
      await this.evictSlotLocked(slot).catch(() => undefined);
      throw error;
    }

    if (slot.hasHandle && slot.version === loaded.cred.credentialVersion && slot.digest === loaded.digest) {
      slot.lastUsedMs = nowMs;
      slot.checkedAtMs = nowMs;
      return slot.handle as T;
    }

    let newHandle: T;
    try {
      newHandle = await this.openFn(loaded.cred);
    } catch (error) {
      const safeDetail = redactCredentialSecrets(error instanceof Error ? error.message : "open failed", loaded.cred);
      throw new OrgDatabaseUnavailableError(`open handle for key ${JSON.stringify(key)}: ${safeDetail}`);
    }

    if (this.closed) {
      await this.closeHandle(newHandle).catch(() => undefined);
      throw new OrgDatabaseRouterClosedError();
    }

    const oldHandle = slot.handle;
    const hadOld = slot.hasHandle;
    slot.handle = newHandle;
    slot.hasHandle = true;
    slot.version = loaded.cred.credentialVersion;
    slot.digest = loaded.digest;
    slot.lastUsedMs = nowMs;
    slot.checkedAtMs = nowMs;

    if (hadOld && oldHandle !== undefined) {
      await this.closeHandle(oldHandle).catch(() => undefined);
    }
    return newHandle;
  }

  private readCredentialFile(key: string): { cred: OrgDatabaseCredential; digest: string } {
    const filePath = join(this.dir, `${key}.json`);
    let raw: Uint8Array;
    try {
      raw = readFileSync(filePath);
    } catch (error) {
      const code = (error as { code?: string } | null)?.code;
      if (code === "ENOENT") {
        throw new OrgDatabaseUnavailableError(`credential file missing for key ${JSON.stringify(key)}`);
      }
      throw new OrgDatabaseUnavailableError(`read credential file for key ${JSON.stringify(key)}`);
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(new TextDecoder().decode(raw));
    } catch {
      throw new OrgDatabaseUnavailableError(`invalid credential json for key ${JSON.stringify(key)}`);
    }
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      throw new OrgDatabaseUnavailableError(`invalid credential json for key ${JSON.stringify(key)}`);
    }
    const cred = parsed as OrgDatabaseCredential;
    validateOrgDatabaseCredential(key, cred);
    const digest = createHash("sha256").update(raw).digest("hex");
    return { cred, digest };
  }

  private resolveKey(organisationId: string): string {
    if (organisationId.trim() === "") {
      throw new OrgDatabaseInvalidKeyError("empty organisation id");
    }
    const key = this.keyForOrganisation(organisationId);
    validateOrgDatabaseKey(key);
    return key;
  }

  private getOrCreateSlot(key: string): OrgDBSlot<T> {
    let slot = this.slots.get(key);
    if (!slot) {
      slot = {
        hasHandle: false,
        handle: undefined,
        version: 0,
        digest: "",
        lastUsedMs: 0,
        checkedAtMs: 0,
        pending: Promise.resolve(),
      };
      this.slots.set(key, slot);
    }
    return slot;
  }

  private async runInSlot<R>(slot: OrgDBSlot<T>, fn: () => Promise<R>): Promise<R> {
    const prev = slot.pending;
    let release = () => {};
    slot.pending = new Promise<void>((resolve) => {
      release = resolve;
    });
    await prev;
    try {
      return await fn();
    } finally {
      release();
    }
  }

  private async evictSlotLocked(slot: OrgDBSlot<T>): Promise<void> {
    if (!slot.hasHandle) {
      return;
    }
    const old = slot.handle;
    slot.handle = undefined;
    slot.hasHandle = false;
    slot.version = 0;
    slot.digest = "";
    slot.lastUsedMs = 0;
    slot.checkedAtMs = 0;
    if (old !== undefined) {
      await this.closeHandle(old);
    }
  }

  private async closeHandle(handle: T): Promise<void> {
    if (!this.closeFn) {
      return;
    }
    await this.closeFn(handle);
  }
}

function validateOrgDatabaseCredential(expectedKey: string, cred: OrgDatabaseCredential): void {
  if (cred.schemaVersion !== ORG_DATABASE_SCHEMA_VERSION) {
    throw new OrgDatabaseUnavailableError(
      `unsupported schema version ${String(cred.schemaVersion)} for key ${JSON.stringify(expectedKey)}`,
    );
  }
  if (cred.key !== expectedKey) {
    throw new OrgDatabaseUnavailableError(`credential key mismatch for key ${JSON.stringify(expectedKey)}`);
  }
  if (typeof cred.url !== "string" || cred.url.trim() === "") {
    throw new OrgDatabaseUnavailableError(`missing database url for key ${JSON.stringify(expectedKey)}`);
  }
}

function defaultKeyForOrganisation(organisationId: string): string {
  validateOrgDatabaseKey(organisationId);
  return organisationId;
}

function resolveOrgDBDir(dir?: string): string {
  const trimmed = (dir ?? "").trim();
  if (trimmed !== "") {
    return trimmed;
  }
  const envVal = readProcessEnv(ENV_HOSTING_DATABASE_CREDENTIALS_DIR);
  if (envVal !== "") {
    return envVal;
  }
  return DEFAULT_HOSTING_DATABASE_CREDENTIALS_DIR;
}

function readProcessEnv(name: string): string {
  const proc = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process;
  return (proc?.env?.[name] ?? "").trim();
}

function redactCredentialSecrets(message: string, cred: OrgDatabaseCredential): string {
  let out = message;
  if (cred.url) {
    out = out.split(cred.url).join("[redacted]");
  }
  if (cred.password) {
    out = out.split(cred.password).join("[redacted]");
  }
  return out;
}

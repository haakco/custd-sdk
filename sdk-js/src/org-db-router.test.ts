import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  renameSync,
  rmSync,
  symlinkSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  DEFAULT_HOSTING_DATABASE_CREDENTIALS_DIR,
  ENV_HOSTING_DATABASE_CREDENTIALS_DIR,
  formatOrgDatabaseCredential,
  ORG_DATABASE_SCHEMA_VERSION,
  type OrgDatabaseCredential,
  OrgDatabaseInvalidKeyError,
  type OrgDatabaseMeta,
  OrgDatabaseRouterClosedError,
  OrgDatabaseUnavailableError,
  OrgDBRouter,
  readOrgDatabaseMeta,
  validateOrgDatabaseKey,
} from "./org-db-router.js";

type OrgDBFixture = {
  schemaVersion: number;
  defaultDir: string;
  envDirVar: string;
  validKeys: string[];
  invalidKeys: Array<{ key: string; reason: string }>;
  validMeta: OrgDatabaseMeta;
  invalidMetaSchemaVersion: OrgDatabaseMeta;
  validCredential: OrgDatabaseCredential;
  rotatedCredential: OrgDatabaseCredential;
  invalidCredentialSchemaVersion: OrgDatabaseCredential;
  redactedSecrets: string[];
};

const fixture: OrgDBFixture = JSON.parse(
  readFileSync(new URL("../../contract-fixtures/org-db-router.json", import.meta.url), "utf8"),
);

const tempDirs: string[] = [];

function makeTempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), "custd-org-db-"));
  tempDirs.push(dir);
  return dir;
}

function writeJsonAtomic(path: string, value: unknown): void {
  const tmp = `${path}.tmp`;
  writeFileSync(tmp, JSON.stringify(value), { mode: 0o600 });
  renameSync(tmp, path);
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) rmSync(dir, { recursive: true, force: true });
  }
});

describe("OrgDBRouter contract fixtures", () => {
  it("matches constants and validates keys against the shared fixture", () => {
    expect(ORG_DATABASE_SCHEMA_VERSION).toBe(fixture.schemaVersion);
    expect(DEFAULT_HOSTING_DATABASE_CREDENTIALS_DIR).toBe(fixture.defaultDir);
    expect(ENV_HOSTING_DATABASE_CREDENTIALS_DIR).toBe(fixture.envDirVar);

    for (const key of fixture.validKeys) {
      expect(() => validateOrgDatabaseKey(key)).not.toThrow();
    }
    for (const tc of fixture.invalidKeys) {
      expect(() => validateOrgDatabaseKey(tc.key), `invalid key ${tc.key} (${tc.reason})`).toThrow(
        OrgDatabaseInvalidKeyError,
      );
    }
  });

  it("reads valid _meta.json and rejects invalid schemaVersion", () => {
    const dir = makeTempDir();
    writeJsonAtomic(join(dir, "_meta.json"), fixture.validMeta);
    const meta = readOrgDatabaseMeta(dir);
    expect(meta).toEqual(fixture.validMeta);

    writeJsonAtomic(join(dir, "_meta.json"), fixture.invalidMetaSchemaVersion);
    expect(() => readOrgDatabaseMeta(dir)).toThrow(OrgDatabaseUnavailableError);
  });

  it("hot-swaps on credentialVersion + SHA-256 digest, fails closed, and redacts secrets", async () => {
    const dir = makeTempDir();
    const key = fixture.validCredential.key;
    writeJsonAtomic(join(dir, `${key}.json`), fixture.validCredential);

    type FakeHandle = { id: number; version: number; closed: boolean };
    let seq = 0;
    const handles: FakeHandle[] = [];
    let nowMs = 1_000_000;

    const router = new OrgDBRouter<FakeHandle>(
      { dir, refreshIntervalMs: 0, idleTtlMs: 60_000, now: () => nowMs },
      (cred) => {
        seq += 1;
        const h = { id: seq, version: cred.credentialVersion, closed: false };
        handles.push(h);
        return h;
      },
      (h) => {
        h.closed = true;
      },
    );

    // Lazy open + cache hit.
    expect(handles.length).toBe(0);
    const h1 = await router.forOrganisation(key);
    const h1Again = await router.forOrganisation(key);
    expect(h1).toBe(h1Again);
    expect(h1.version).toBe(1);
    expect(handles.length).toBe(1);

    // Hot rotation swaps handle and closes old one.
    writeJsonAtomic(join(dir, `${key}.json`), fixture.rotatedCredential);
    const h2 = await router.forOrganisation(key);
    expect(h2.version).toBe(2);
    expect(h2.id).not.toBe(h1.id);
    expect(h1.closed).toBe(true);

    // Idle eviction closes handle when past idleTtlMs.
    nowMs += 60_001;
    expect(await router.evictIdle()).toBe(1);
    expect(h2.closed).toBe(true);

    // Invalid schemaVersion fails closed and leaks no secrets.
    writeJsonAtomic(join(dir, `${key}.json`), fixture.invalidCredentialSchemaVersion);
    let errText = "";
    try {
      await router.forOrganisation(key);
    } catch (err) {
      expect(err).toBeInstanceOf(OrgDatabaseUnavailableError);
      errText = (err as Error).message;
    }
    const formatted = `${formatOrgDatabaseCredential(fixture.validCredential)} ${errText}`;
    for (const secret of fixture.redactedSecrets) {
      expect(formatted).not.toContain(secret);
    }

    // Fail closed when open callback throws a message containing the password/url.
    writeJsonAtomic(join(dir, `${key}.json`), fixture.validCredential);
    const failingRouter = new OrgDBRouter<FakeHandle>({ dir, refreshIntervalMs: 0 }, (cred) => {
      throw new Error(`dial failed for ${cred.url} with ${cred.password}`);
    });
    let openErrMsg = "";
    try {
      await failingRouter.forOrganisation(key);
    } catch (err) {
      expect(err).toBeInstanceOf(OrgDatabaseUnavailableError);
      openErrMsg = (err as Error).message;
    }
    for (const secret of fixture.redactedSecrets) {
      expect(openErrMsg).not.toContain(secret);
    }

    // forPrincipal rejects missing principal/orgId.
    await expect(router.forPrincipal(null)).rejects.toThrow(OrgDatabaseUnavailableError);
    await expect(router.forPrincipal({ organisationId: "" })).rejects.toThrow(OrgDatabaseUnavailableError);

    // Close prevents subsequent lookups.
    await router.close();
    await expect(router.forOrganisation(key)).rejects.toThrow(OrgDatabaseRouterClosedError);
  });

  it("hot-rotates across atomic kubelet ..data symlink swaps and fails closed on deletion", async () => {
    const dir = makeTempDir();
    const data1 = join(dir, "..data_1");
    const data2 = join(dir, "..data_2");
    mkdirSync(data1, { recursive: true });
    mkdirSync(data2, { recursive: true });

    const key = fixture.validCredential.key;
    writeJsonAtomic(join(data1, `${key}.json`), fixture.validCredential);
    writeJsonAtomic(join(data2, `${key}.json`), fixture.rotatedCredential);

    symlinkSync("..data_1", join(dir, "..data"));
    symlinkSync(join("..data", `${key}.json`), join(dir, `${key}.json`));

    const closedIds: number[] = [];
    let seq = 0;
    const router = new OrgDBRouter<{ id: number; version: number }>(
      { dir, refreshIntervalMs: 0 },
      (cred) => ({ id: ++seq, version: cred.credentialVersion }),
      (h) => {
        closedIds.push(h.id);
      },
    );

    const first = await router.forOrganisation(key);
    expect(first.version).toBe(1);

    symlinkSync("..data_2", join(dir, "..data_tmp"));
    renameSync(join(dir, "..data_tmp"), join(dir, "..data"));

    const second = await router.forOrganisation(key);
    expect(second.version).toBe(2);
    expect(closedIds).toEqual([first.id]);

    // Deleting the credential file evicts the cached handle and fails closed.
    unlinkSync(join(data2, `${key}.json`));
    await expect(router.forOrganisation(key)).rejects.toThrow(OrgDatabaseUnavailableError);
    expect(closedIds).toEqual([first.id, second.id]);

    await router.close();
  });
});

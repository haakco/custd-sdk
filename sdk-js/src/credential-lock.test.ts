import { type ChildProcess, spawn } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import process from "node:process";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { credentialLockPath, lockCredential } from "./credential-lock.js";

const { lock } = JSON.parse(
  readFileSync(new URL("../../contract-fixtures/native-credential.json", import.meta.url), "utf8"),
) as { lock: { service: string; account: string; file: string } };

/** Another process that holds the lock until it is killed. */
async function holdInAnotherProcess(path: string): Promise<ChildProcess> {
  const lockModule = new URL("./credential-lock.ts", import.meta.url).href;
  const code = `import { lockCredential } from ${JSON.stringify(lockModule)};
    await lockCredential("child", ${JSON.stringify(path)});
    process.stdout.write("locked");
    setInterval(() => undefined, 1000);`;
  const child = spawn(process.execPath, ["--input-type=module", "-e", code], { stdio: ["ignore", "pipe", "inherit"] });
  await new Promise<void>((resolve) => child.stdout.once("data", () => resolve()));
  return child;
}

describe("lockCredential", () => {
  let home: string;
  beforeEach(() => {
    home = mkdtempSync(join(tmpdir(), "custd-lock-"));
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    rmSync(home, { recursive: true, force: true });
  });

  it("uses the lock file every SDK shares", () => {
    vi.stubEnv("HOME", home);
    vi.stubEnv("USERPROFILE", home);
    expect(credentialLockPath(lock.service, lock.account)).toBe(join(home, lock.file));
  });

  it("waits a bounded time for another process and is free once that is killed", async () => {
    const path = join(home, "locks", "x.lock");
    const child = await holdInAnotherProcess(path);
    await expect(lockCredential("parent", path, 100)).rejects.toThrow(/has not finished/);
    const exited = new Promise<void>((resolve) => child.once("exit", () => resolve()));
    child.kill("SIGKILL");
    await exited;
    (await lockCredential("parent", path, 5000))();
  });

  it("excludes other sessions of this process, also without a usable file", async () => {
    writeFileSync(join(home, "file"), "");
    const path = join(home, "file", "x.lock");
    const release = await lockCredential("process", path);
    await expect(lockCredential("process", path, 60)).rejects.toThrow(/has not finished/);
    release();
    (await lockCredential("process", path, 60))();
  });
});

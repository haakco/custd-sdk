import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { closeSync, constants, mkdirSync, openSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import process from "node:process";

// The lock of one stored login. Its holder may read the login, exchange its refresh token and
// save the answer without another session, in this process or another one, doing the same.
//
// Between processes the lock is an operating system lock on a small empty file, which the system
// releases when its holder dies. Every Custd SDK uses the same file (see
// contract-fixtures/native-credential.json). Where that file cannot be opened or locked, such as
// a read-only home directory, the lock covers this process only: sign-in must not depend on it.
//
// Node has no call to lock a file. macOS and the BSDs can lock while opening, Windows can open a
// file for one program alone, and on Linux the `flock` command locks a file this process opened.

const WAIT_MS = 60_000;
const POLL_MS = 50;
/** O_EXLOCK of macOS and the BSDs, which Node does not name. */
const BSD_EXCLUSIVE_LOCK = 0x20;
/** UV_FS_O_EXLOCK, which Node passes on to Windows but does not name. */
const WINDOWS_EXCLUSIVE_OPEN = 0x10000000;
const LOCKING_FLAGS: Record<string, number | undefined> = {
  darwin: BSD_EXCLUSIVE_LOCK | constants.O_NONBLOCK,
  freebsd: BSD_EXCLUSIVE_LOCK | constants.O_NONBLOCK,
  netbsd: BSD_EXCLUSIVE_LOCK | constants.O_NONBLOCK,
  openbsd: BSD_EXCLUSIVE_LOCK | constants.O_NONBLOCK,
  win32: WINDOWS_EXCLUSIVE_OPEN,
};
const HELD_CODES = ["EAGAIN", "EBUSY"];

const heldInProcess = new Set<string>();

/** The lock file of one account, or undefined when this user has no home directory. */
export function credentialLockPath(service: string, account: string): string | undefined {
  const name = createHash("sha256").update(`${service}\n${account}`).digest("hex");
  try {
    return join(homedir(), ".custd", "sign-in-locks", `${name}.lock`);
  } catch {
    return undefined;
  }
}

/**
 * Takes the lock named `key` in this process and then, when a path is given, on that file.
 * Resolves with the function that releases it.
 */
export async function lockCredential(key: string, path?: string, waitMs = WAIT_MS): Promise<() => void> {
  const deadline = performance.now() + waitMs;
  while (heldInProcess.has(key)) await pollAgain(deadline);
  heldInProcess.add(key);
  try {
    let file = path === undefined ? undefined : await tryLockFile(path);
    while (file === "held" && path !== undefined) {
      await pollAgain(deadline);
      file = await tryLockFile(path);
    }
    const locked = file;
    return () => {
      if (typeof locked === "number") closeSync(locked);
      heldInProcess.delete(key);
    };
  } catch (error) {
    heldInProcess.delete(key);
    throw error;
  }
}

async function pollAgain(deadline: number): Promise<void> {
  if (performance.now() >= deadline) {
    throw new Error("custd: another sign-in or token refresh for this app has not finished; try again");
  }
  await new Promise((resolve) => setTimeout(resolve, POLL_MS));
}

/** The locked file, or undefined when files cannot be locked here. */
async function tryLockFile(path: string): Promise<number | "held" | undefined> {
  const lockingFlags = LOCKING_FLAGS[process.platform];
  if (lockingFlags === undefined && process.platform !== "linux") return undefined;
  let file: number;
  try {
    mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
    file = openSync(path, constants.O_RDWR | constants.O_CREAT | (lockingFlags ?? 0), 0o600);
  } catch (error) {
    return HELD_CODES.includes((error as { code?: string }).code ?? "") ? "held" : undefined;
  }
  if (lockingFlags !== undefined) return file;
  const result = await flockCommand(file);
  if (result === "locked") return file;
  closeSync(file);
  return result;
}

/** The lock belongs to the open file, so it stays after the command ends. */
function flockCommand(file: number): Promise<"locked" | "held" | undefined> {
  return new Promise((resolve) => {
    const command = spawn("flock", ["-x", "-n", "3"], { stdio: ["ignore", "ignore", "ignore", file] });
    command.once("error", () => resolve(undefined));
    command.once("exit", (code) => resolve(code === 0 ? "locked" : code === 1 ? "held" : undefined));
  });
}

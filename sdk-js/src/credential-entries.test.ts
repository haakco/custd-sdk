import { Buffer } from "node:buffer";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import process from "node:process";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CredentialEntries, windowsCredentialTarget, withLegacyEntryFallback } from "./credential-entries.js";
import { KeychainNativeTokenStore } from "./native-sign-in.js";

const ACCOUNT = "client";
const WINDOWS_TARGET_FIXTURE = (
  JSON.parse(readFileSync(new URL("../../contract-fixtures/native-credential.json", import.meta.url), "utf8")) as {
    windowsTarget: { service: string; account: string; target: string };
  }
).windowsTarget;

/** A credential store with the Windows size limit for UTF-16 entries that can stop at one write. */
class LimitedStore {
  writes = 0;
  constructor(
    readonly values = new Map<string, string>(),
    public stopAt = 0,
  ) {}

  readonly open = (account: string) => ({
    getPassword: () => this.values.get(account) ?? null,
    setPassword: (password: string) => {
      if (password.length * 2 > 2560) throw new Error("password is longer than platform limit of 2560 chars");
      this.#countWrite();
      this.values.set(account, password);
    },
    deletePassword: () => {
      this.#countWrite();
      return this.values.delete(account);
    },
  });

  /** Runs before one write, as another process would. */
  beforeWrite: { at: number; run: () => void } | undefined;

  #countWrite(): void {
    const hook = this.beforeWrite;
    if (hook && this.writes + 1 >= hook.at) {
      this.beforeWrite = undefined;
      hook.run();
    }
    this.writes += 1;
    if (this.stopAt > 0 && this.writes >= this.stopAt) throw new Error("credential store stopped");
  }
}

/** The save of v3.203.0 for a large credential, which takes no lock. */
function saveAsV3203(store: LimitedStore, credential: string): void {
  const stored = store.open(ACCOUNT).getPassword() ?? "{}";
  const [slot, replaced] = (JSON.parse(stored) as { slot?: string }).slot === "a" ? ["b", "a"] : ["a", "b"];
  const encoded = Buffer.from(credential).toString("base64");
  const parts = Math.ceil(encoded.length / 1200);
  for (let index = 0; index < parts; index += 1) {
    store.open(`${ACCOUNT}#${slot}#${index}`).setPassword(encoded.slice(index * 1200, (index + 1) * 1200));
  }
  const sha256 = createHash("sha256").update(encoded).digest("hex");
  store.open(ACCOUNT).setPassword(JSON.stringify({ slot, parts, sha256 }));
  let count = 0;
  while (store.open(`${ACCOUNT}#${replaced}#${count}`).getPassword() !== null) count += 1;
  for (let index = count - 1; index >= 0; index -= 1) store.open(`${ACCOUNT}#${replaced}#${index}`).deletePassword();
}

const keyring = vi.hoisted(() => ({
  open: (_account: string): unknown => undefined,
  openWithTarget: (_target: string, _service: string, _account: string): unknown => undefined,
}));
vi.mock("@napi-rs/keyring", () => {
  // A constructor may return another object, so each Entry is one of the fake store's.
  function Entry(_service: string, account: string) {
    return keyring.open(account);
  }
  Entry.withTarget = (target: string, service: string, account: string) =>
    keyring.openWithTarget(target, service, account);
  return { Entry };
});

const large = (letter: string) => letter.repeat(5000);

describe("CredentialEntries", () => {
  let store: LimitedStore;
  const entries = (from: LimitedStore) => new CredentialEntries(from.open, ACCOUNT);

  beforeEach(() => {
    store = new LimitedStore();
    keyring.open = store.open;
  });

  it("keeps a large credential within the entry limit, replaces it and clears it", () => {
    for (const credential of [large("a"), large("b"), large("é"), "small"]) {
      entries(store).save(credential);
      expect(entries(store).load()).toBe(credential);
    }
    expect([...store.values]).toEqual([[ACCOUNT, "small"]]);

    entries(store).save(large("a"));
    entries(store).clear();
    expect(store.values.size).toBe(0);
  });

  it("still reads a single entry from an earlier version", () => {
    store.values.set(ACCOUNT, large("a"));
    expect(entries(store).load()).toBe(large("a"));
  });

  it("keeps a whole credential when a save stops at any write, and clears every part", () => {
    entries(store).save(large("a"));
    for (let stopAt = 1, finished = false; !finished; stopAt += 1) {
      const stopped = new LimitedStore(new Map(store.values), stopAt);
      let want = large("b");
      try {
        entries(stopped).save(large("b"));
      } catch {
        want = large("a");
      }
      finished = stopped.writes < stopAt;
      expect(entries(stopped).load() === want, `stopped at write ${stopAt}`).toBe(true);
      stopped.stopAt = 0;
      entries(stopped).clear();
      expect(stopped.values.size).toBe(0);
    }
  });

  it("is safe against an earlier version saving at the same time", () => {
    const save = (to: LimitedStore, credential: string) => entries(to).save(credential);
    for (const [first, paused, other] of [
      [save, save, saveAsV3203],
      [save, saveAsV3203, save],
      [saveAsV3203, save, saveAsV3203],
      [saveAsV3203, saveAsV3203, save],
    ] as const) {
      for (let hookAt = 1, finished = false; !finished; hookAt += 1) {
        const shared = new LimitedStore();
        first(shared, large("0"));
        shared.beforeWrite = { at: shared.writes + hookAt, run: () => other(shared, large("2")) };
        paused(shared, large("1"));
        finished = shared.beforeWrite !== undefined;
        expect([large("1"), large("2")].includes(entries(shared).load() ?? ""), `paused at write ${hookAt}`).toBe(true);
      }
    }
  });

  it("reads a credential with a damaged part as signed out", () => {
    entries(store).save(large("a"));
    store.values.set(`${ACCOUNT}#c#1`, "mixed");
    expect(entries(store).load()).toBeUndefined();
    store.values.delete(`${ACCOUNT}#c#1`);
    expect(entries(store).load()).toBeUndefined();
  });

  it("lets the keychain store keep a token larger than one entry", async () => {
    const keychain = new KeychainNativeTokenStore("custd-sdk-test");
    const tokens = { accessToken: "t".repeat(4096), refreshToken: "rt", expiresAtMs: 7000 };
    await keychain.save(ACCOUNT, tokens);
    expect(await keychain.load(ACCOUNT)).toEqual(tokens);
    await keychain.clear(ACCOUNT);
    expect(await keychain.load(ACCOUNT)).toBeUndefined();
    expect(store.values.size).toBe(0);
  });

  it("reads single and split credentials written by go-keyring on macOS", async () => {
    const wrapBase64 = (value: string) => `go-keyring-base64:${Buffer.from(value).toString("base64")}`;
    const wrapHex = (value: string) =>
      `go-keyring-encoded:${Array.from(new TextEncoder().encode(value), (byte) => byte.toString(16).padStart(2, "0")).join("")}`;
    const small = '{"accessToken":"at-go","refreshToken":"rt-go","expiresAt":1766780000}';
    store.values.set(ACCOUNT, wrapBase64(small));
    expect(entries(store).load()).toBe(small);

    store.values.set(ACCOUNT, wrapHex(small));
    expect(entries(store).load()).toBe(small);

    const payload = JSON.stringify({ accessToken: "g".repeat(4000), refreshToken: "rt-go", expiresAt: 1766780000 });
    const rawStore = new LimitedStore();
    new CredentialEntries(rawStore.open, ACCOUNT).save(payload);
    for (const [key, value] of rawStore.values.entries()) {
      store.values.set(key, wrapBase64(value));
    }
    expect(entries(store).load()).toBe(payload);
  });

  it("falls back to raw string when go-keyring-encoded hex contains invalid UTF-8", () => {
    const raw = "go-keyring-encoded:fffe";
    store.values.set(ACCOUNT, raw);
    expect(entries(store).load()).toBe(raw);
  });

  it("uses the canonical Windows target name with legacy read fallback and delete", async () => {
    const { service, account, target } = WINDOWS_TARGET_FIXTURE;
    expect(windowsCredentialTarget(service, account)).toBe(target);

    const byTarget = new Map<string, string>();
    const makeEntry = (key: string) => ({
      getPassword: () => byTarget.get(key) ?? null,
      setPassword: (password: string) => {
        byTarget.set(key, password);
      },
      deletePassword: () => byTarget.delete(key),
    });

    const legacyKey = `${account}.${service}`;
    const wrapped = withLegacyEntryFallback(makeEntry(target), makeEntry(legacyKey));
    byTarget.set(legacyKey, "legacy");
    expect(wrapped.getPassword()).toBe("legacy");
    wrapped.setPassword("canonical");
    expect(byTarget.get(target)).toBe("canonical");
    expect(wrapped.getPassword()).toBe("canonical");
    expect(wrapped.deletePassword()).toBe(true);
    expect(byTarget.size).toBe(0);

    const originalPlatform = Object.getOwnPropertyDescriptor(process, "platform");
    Object.defineProperty(process, "platform", { value: "win32", configurable: true });
    try {
      keyring.open = (name: string) => makeEntry(`${name}.${service}`);
      keyring.openWithTarget = (targetName: string) => makeEntry(targetName);
      const keychain = new KeychainNativeTokenStore(service);
      const legacyPayload = JSON.stringify({ accessToken: "at-old", refreshToken: "rt-old", expiresAt: 100 });
      byTarget.set(legacyKey, legacyPayload);
      expect(await keychain.load(account)).toEqual({
        accessToken: "at-old",
        refreshToken: "rt-old",
        expiresAtMs: 100_000,
      });

      const fresh = { accessToken: "at-new", refreshToken: "rt-new", expiresAtMs: 200_000 };
      await keychain.save(account, fresh);
      expect(byTarget.has(target)).toBe(true);
      expect(JSON.parse(byTarget.get(target) ?? "")).toEqual({
        accessToken: "at-new",
        refreshToken: "rt-new",
        expiresAt: 200,
      });
      await keychain.clear(account);
      expect(byTarget.size).toBe(0);
    } finally {
      if (originalPlatform) Object.defineProperty(process, "platform", originalPlatform);
    }
  });
});

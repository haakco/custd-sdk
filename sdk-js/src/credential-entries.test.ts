import { beforeEach, describe, expect, it, vi } from "vitest";
import { CredentialEntries } from "./credential-entries.js";
import { KeychainNativeTokenStore } from "./native-sign-in.js";

const ACCOUNT = "client";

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

  #countWrite(): void {
    this.writes += 1;
    if (this.stopAt > 0 && this.writes >= this.stopAt) throw new Error("credential store stopped");
  }
}

const keyring = vi.hoisted(() => ({ open: (_account: string): unknown => undefined }));
vi.mock("@napi-rs/keyring", () => ({
  // A constructor may return another object, so each Entry is one of the fake store's.
  Entry: function Entry(_service: string, account: string) {
    return keyring.open(account);
  },
}));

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

  it("reads a credential with a damaged part as signed out", () => {
    entries(store).save(large("a"));
    store.values.set(`${ACCOUNT}#a#1`, "mixed");
    expect(entries(store).load()).toBeUndefined();
    store.values.delete(`${ACCOUNT}#a#1`);
    expect(entries(store).load()).toBeUndefined();
  });

  it("lets the keychain store keep a token larger than one entry", async () => {
    const keychain = new KeychainNativeTokenStore("custd-sdk-test");
    const tokens = { accessToken: "t".repeat(4096), refreshToken: "rt", expiresAtMs: 7 };
    await keychain.save(ACCOUNT, tokens);
    expect(await keychain.load(ACCOUNT)).toEqual(tokens);
    await keychain.clear(ACCOUNT);
    expect(await keychain.load(ACCOUNT)).toBeUndefined();
    expect(store.values.size).toBe(0);
  });
});
